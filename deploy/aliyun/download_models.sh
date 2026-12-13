#!/bin/sh
set -eu

MODEL_DIR="${MODEL_DIR:-/models}"
mkdir -p "$MODEL_DIR"

MINIO_ENDPOINT="${MINIO_ENDPOINT:-http://127.0.0.1:9000}"
MINIO_BUCKET="${MINIO_BUCKET:-fish-models}"
MINIO_ACCESS_KEY="${MINIO_ACCESS_KEY:-cheng}"
MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-cheng123456}"

# 模型文件放 MinIO，容器启动时拉取；已存在就跳过（/models 是持久卷）。
for key in \
  "models/seg-002-fish10.onnx" \
  "models/det-002-ten-class.onnx" \
  "models/cls-exp006-seed0.onnx"
do
  name="$(basename "$key")"
  target="$MODEL_DIR/$name"
  if [ -s "$target" ]; then
    echo "[model] skip existing $name"
    continue
  fi
  echo "[model] download $key"
  curl -fsS --retry 3 --retry-delay 2 \
    --aws-sigv4 "aws:amz:us-east-1:s3" \
    --user "${MINIO_ACCESS_KEY}:${MINIO_SECRET_KEY}" \
    -o "$target" \
    "${MINIO_ENDPOINT}/${MINIO_BUCKET}/${key}"
done

exec python -m model_service.run_worker
