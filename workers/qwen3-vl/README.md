# Qwen3 VL Modal worker

Deploy with `modal deploy workers/qwen3-vl/modal_app.py`. The Modal secret
`qwen3-vl-4b` must contain `QWEN3_VL_WORKER_TOKEN`. The endpoint accepts a
POST with `Authorization: Bearer <token>` and JSON:

```json
{"prompt":"Describe these images in order.","images":["<base64 image>"],"max_tokens":512}
```

The response contains `model` and `text`. Images are supplied in chronological
order; use the prompt to explain their timestamps. The worker accepts 1–24
images and scales to zero. Recap V2 Auto read can use it for scene descriptions (`lib/qwen-vision-worker.ts`).
