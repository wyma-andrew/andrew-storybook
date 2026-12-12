import { VideoCutterEditor } from "@/components/video-cutter/VideoCutterEditor";

export default async function VideoCutterProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VideoCutterEditor projectId={id} />;
}
