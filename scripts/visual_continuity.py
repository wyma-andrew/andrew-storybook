import argparse
import json
import math
import sys
from bisect import bisect_left
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from time import perf_counter
from typing import Optional

import av
import cv2
import numpy as np
from scenedetect.detectors import AdaptiveDetector


SAMPLE_INTERVAL = 0.125
FRAME_LONG_EDGE = 384
DISSOLVE_MAX_ERROR = 0.08


@dataclass
class Transition:
    time: float
    method: str
    same_view: bool
    start: Optional[float] = None
    end: Optional[float] = None
    strength: float = 0


def frame_size(width, height):
    scale = min(1, FRAME_LONG_EDGE / max(width, height))
    return max(2, round(width * scale)), max(2, round(height * scale))


def comparison_area(gray):
    height, width = gray.shape
    return gray[round(height * 0.08):round(height * 0.75),
                round(width * 0.07):round(width * 0.93)]


def same_camera_view(before, after, orb, matcher):
    # Exact equality also handles untextured freeze frames where ORB has no descriptors.
    if np.array_equal(before, after):
        return True
    before_points, before_descriptors = orb.detectAndCompute(before, None)
    after_points, after_descriptors = orb.detectAndCompute(after, None)
    if before_descriptors is None or after_descriptors is None or len(after_descriptors) < 2:
        return False

    matches = [
        pair[0] for pair in matcher.knnMatch(before_descriptors, after_descriptors, k=2)
        if len(pair) == 2 and pair[0].distance < 0.75 * pair[1].distance
    ]
    if len(matches) < 15:
        return False
    source = np.float32([before_points[match.queryIdx].pt for match in matches])
    target = np.float32([after_points[match.trainIdx].pt for match in matches])
    transform, inliers = cv2.estimateAffinePartial2D(
        source, target, method=cv2.RANSAC, ransacReprojThreshold=2.5
    )
    if transform is None:
        return False

    mask = inliers.ravel().astype(bool)
    if mask.sum() < 15 or mask.mean() < 0.60:
        return False
    min_area = before.size * 0.09
    if min(cv2.contourArea(cv2.convexHull(points[mask])) for points in (source, target)) < min_area:
        return False
    scale = math.hypot(transform[0, 0], transform[1, 0])
    rotation = math.degrees(math.atan2(transform[1, 0], transform[0, 0]))
    height, width = before.shape
    center = np.array([width / 2, height / 2])
    shift = (transform[:, :2] @ center + transform[:, 2] - center) / (width, height)
    return 0.65 <= scale <= 1.55 and abs(rotation) <= 12 and np.linalg.norm(shift) <= 0.25


def measure_dissolve(samples):
    start, _, before = samples[0]
    end, _, after = samples[-1]
    change = after - before
    energy = float(np.mean(change * change))
    if energy < 20 ** 2:
        return None

    # A moving subject can change the endpoints as much as a cut. In a dissolve,
    # intermediate images should also resemble an ordered mixture of both views.
    weights = []
    mixed = []
    for at, _, image in samples[1:-1]:
        offset = image - before
        weight = float(np.mean(offset * change) / energy)
        weights.append(weight)
        if 0.15 <= weight <= 0.85:
            residual = offset - weight * change
            error = float(np.mean(residual * residual) / energy)
            if error <= DISSOLVE_MAX_ERROR:
                mixed.append((at, weight, error))

    if len(mixed) < (1 if len(samples) <= 5 else 2):
        return None
    if any(b < a - 0.08 for a, b in zip(weights, weights[1:])):
        return None
    if min(weights) < -0.22 or max(weights) > 1.22:
        return None

    weight_span = mixed[-1][1] - mixed[0][1]
    if len(samples) > 5 and weight_span < 0.25:
        return None
    at, weight, error = min(mixed, key=lambda sample: abs(sample[1] - 0.5))
    score = (DISSOLVE_MAX_ERROR - error) * math.sqrt(energy) * (1 - abs(weight - 0.5))
    return Transition(at, "windowed_dissolve", False, start, end, score)


def settle_windows(pending, through, cut_times, orb, matcher):
    ready = []
    checked = 0
    pending.sort(key=lambda item: item[0].time)
    while pending and pending[0][0].time + 0.65 <= through:
        group_end = pending[0][0].time + 0.65
        group = []
        while pending and pending[0][0].time <= group_end:
            window, before, after = pending.pop(0)
            cut = bisect_left(cut_times, min(window.start, window.time - 0.25))
            if cut == len(cut_times) or cut_times[cut] > max(window.end, window.time + 0.25):
                group.append((window, before, after))
        if group:
            window, before, after = max(group, key=lambda item: item[0].strength)
            checked += 1
            if not same_camera_view(before, after, orb, matcher):
                ready.append(window)
    return ready, checked


def ms(seconds):
    return round(seconds * 1000)


def timeline_report(input_path, warning_duration):
    started = perf_counter()
    cv2.setNumThreads(1)
    orb = cv2.ORB_create(700, edgeThreshold=14, fastThreshold=12)
    matcher = cv2.BFMatcher(cv2.NORM_HAMMING)
    cuts = []
    split_times = []
    windows = []
    pending_windows = []
    samples = deque(maxlen=13)
    recent_frames = deque(maxlen=8)
    sample_count = 0
    frames_analyzed = 0
    previous_time = None
    first_time = None
    next_sample = None
    last_frame_duration = 0
    feature_checks = 0

    with av.open(str(input_path)) as media:
        stream = next(
            (video for video in media.streams.video if not video.disposition & av.stream.Disposition.attached_pic),
            None,
        )
        if stream is None:
            raise ValueError("The MP4 has no playable video stream.")
        stream.codec_context.thread_count = 2
        stream.thread_type = "FRAME"
        width, height = frame_size(stream.width, stream.height)
        rate = float(stream.average_rate or 30)
        detector = AdaptiveDetector(min_scene_len=max(1, round(rate * 0.10)))
        origin = media.start_time / av.time_base if media.start_time is not None else None
        container_duration = media.duration / av.time_base if media.duration is not None else None

        for frame in media.decode(stream):
            if frame.time is None:
                raise ValueError("The video contains a frame without a presentation timestamp.")
            if origin is None:
                origin = frame.time
            timestamp = max(0, frame.time - origin)
            if previous_time is not None and timestamp < previous_time:
                raise ValueError("The video has non-monotonic presentation timestamps.")
            if first_time is None:
                first_time = next_sample = timestamp

            image = frame.to_ndarray(width=width, height=height, format="bgr24")
            gray = comparison_area(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)).copy()
            recent_frames.append((timestamp, gray))
            for cut in detector.process_frame(frames_analyzed, image):
                offset = cut - frames_analyzed - 1
                at, after = recent_frames[offset]
                _, before = recent_frames[offset - 1]
                feature_checks += 1
                same_view = same_camera_view(before, after, orb, matcher)
                cuts.append(Transition(at, "adaptive_cut", same_view))
                if not same_view:
                    split_times.append(at)

            if timestamp >= next_sample - 1e-7:
                small = cv2.resize(gray, (48, 48), interpolation=cv2.INTER_AREA).astype(np.float32)
                samples.append((timestamp, gray, small))
                sample_count += 1
                sample_number = math.floor((timestamp - first_time + 1e-7) / SAMPLE_INTERVAL)
                next_sample = first_time + (sample_number + 1) * SAMPLE_INTERVAL
                recent_samples = list(samples)
                for length in (5, 9, 13):
                    if len(samples) < length:
                        break
                    window = recent_samples[-length:]
                    if window[-1][0] - window[0][0] > length * SAMPLE_INTERVAL:
                        continue
                    candidate = measure_dissolve(window)
                    if candidate is not None:
                        pending_windows.append((candidate, window[0][1], window[-1][1]))
                # Give longer windows and the adaptive detector time to report overlapping events.
                ready, checked = settle_windows(pending_windows, timestamp - 1.75, split_times, orb, matcher)
                windows.extend(ready)
                feature_checks += checked

            last_frame_duration = float(frame.duration * frame.time_base) if frame.duration else 0
            if last_frame_duration <= 0:
                last_frame_duration = timestamp - previous_time if previous_time is not None else 0
            previous_time = timestamp
            frames_analyzed += 1

        if first_time is None:
            raise ValueError("The MP4 contains no decodable video frames.")
        video_end = previous_time + (last_frame_duration or 1 / rate)

    ready, checked = settle_windows(pending_windows, math.inf, split_times, orb, matcher)
    feature_checks += checked
    distinct_windows = []
    for window in windows + ready:
        if (distinct_windows and window.time - distinct_windows[-1].time < 0.5
                and window.start < distinct_windows[-1].end):
            if window.strength > distinct_windows[-1].strength:
                distinct_windows[-1] = window
        else:
            distinct_windows.append(window)
    transitions = sorted(cuts + distinct_windows, key=lambda transition: transition.time)

    segments = []
    evidence = []
    start = ms(first_time)
    joined = 0
    methods = set()
    for transition in transitions:
        at = ms(transition.time)
        if not start < at < ms(video_end):
            continue
        evidence.append({
            "time_ms": at,
            "method": transition.method,
            "decision": "same_view_join" if transition.same_view else "split",
            **({"window_start_ms": ms(transition.start), "window_end_ms": ms(transition.end)}
               if transition.start is not None else {}),
        })
        methods.add(transition.method)
        if transition.same_view:
            joined += 1
        else:
            segments.append(segment(start, at, joined, methods))
            start = at
            joined = 0
            methods = {transition.method}

    segments.append(segment(start, ms(video_end), joined, methods))
    warnings = [
        {**item, "reason": "extended_visual_continuity"}
        for item in segments
        if warning_duration is not None and item["duration_ms"] >= warning_duration * 1000
    ]
    return {
        "schema_version": 1,
        "input_file": input_path.name,
        "warning_duration_seconds": warning_duration,
        "summary": {
            "video_duration_ms": ms(max(container_duration or 0, video_end)),
            "visual_start_ms": ms(first_time),
            "visual_end_ms": ms(video_end),
            "continuity_segment_count": len(segments),
            "warning_count": len(warnings),
            "longest_continuity_ms": max(item["duration_ms"] for item in segments),
            "adaptive_cut_candidates": len(cuts),
            "frames_analyzed": frames_analyzed,
            "similarity_samples": sample_count,
            "feature_checks": feature_checks,
            "processing_seconds": round(perf_counter() - started, 3),
        },
        "segments": segments,
        "transitions": evidence,
        "warnings": warnings,
    }


def segment(start, end, joined, methods):
    return {
        "start_ms": start,
        "end_ms": end,
        "duration_ms": end - start,
        "detection_methods": sorted(methods) or ["continuous_scan"],
        "same_view_joins": joined,
    }


def positive_seconds(value):
    duration = float(value)
    if not math.isfinite(duration) or duration <= 0:
        raise argparse.ArgumentTypeError("enter a finite duration greater than zero")
    return duration


def timecode(milliseconds):
    seconds, fraction = divmod(milliseconds, 1000)
    minutes, seconds = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d}.{fraction:03d}"


def terminal_summary(report):
    summary = report["summary"]
    longest = max(report["segments"], key=lambda item: item["duration_ms"])
    threshold = report["warning_duration_seconds"]
    lines = [
        f"Visual continuity summary for {report['input_file']}",
        f"Video duration: {timecode(summary['video_duration_ms'])}",
        f"Analysis processing time: {summary['processing_seconds']:.3f} s",
        f"Total detected segments: {summary['continuity_segment_count']}",
        f"Total warnings: {summary['warning_count']}",
        f"Longest continuous camera view: {longest['duration_ms'] / 1000:.3f} s "
        f"({timecode(longest['start_ms'])}–{timecode(longest['end_ms'])})",
        "Warning duration: disabled (set --warning-duration to enable warnings)"
        if threshold is None else f"Warning duration: {threshold:g} s",
    ]
    if report["warnings"]:
        lines.extend(("", f"{'Start':>12}  {'End':>12}  {'Duration':>10}  Reason"))
        for warning in report["warnings"]:
            duration = f"{warning['duration_ms'] / 1000:.3f} s"
            reason = warning["reason"].replace("_", " ").capitalize()
            lines.append(
                f"{timecode(warning['start_ms']):>12}  {timecode(warning['end_ms']):>12}  "
                f"{duration:>10}  {reason}"
            )
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(
        description="Analyze camera continuity in a finished MP4. Writes JSON to stdout and a summary to stderr."
    )
    parser.add_argument("video", type=Path, help="local final MP4")
    parser.add_argument("--warning-duration", type=positive_seconds, metavar="SECONDS",
                        help="include warnings for views at least this long (optional)")
    args = parser.parse_args()
    if args.video.suffix.lower() != ".mp4" or not args.video.is_file():
        parser.error("video must be an existing local .mp4 file")
    try:
        report = timeline_report(args.video, args.warning_duration)
    except (OSError, ValueError, av.FFmpegError) as error:
        parser.exit(1, f"Analysis failed: {error}\n")
    json.dump(report, sys.stdout, indent=2, allow_nan=False)
    print()
    print(terminal_summary(report), file=sys.stderr)


if __name__ == "__main__":
    main()
