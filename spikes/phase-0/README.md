# Phase 0 spike

Throwaway code behind [spike 0001](../../docs/spikes/0001-onnx-and-network.md). It is not part of
the application, its checks or its dependencies; it is kept so the results can be reproduced.

From this folder:

```sh
docker build -t anonymizer-spike .
docker run --rm --network none anonymizer-spike bun ner.ts cpu    # native ONNX Runtime
docker run --rm --network none anonymizer-spike bun wasm.ts       # onnxruntime-web (WASM)
docker run --rm anonymizer-spike bun probe.ts                     # control: normal network
docker compose up -d                                              # nginx proxy + isolated worker
curl http://127.0.0.1:8787/probe                                  # worker's view of the network
docker compose down
```

`server.ts gateway` is the Bun gateway of the first, failed design (result 3 of the report).
