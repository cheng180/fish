/** 照片选择器的纯函数：把“再次选择”追加到当前批次，而不是覆盖。 */
export type AppendPhotoFilesResult = {
  files: File[];
  added: number;
  duplicate: number;
  overflow: number;
};

function fileKey(file: File): string {
  return `${file.name}\u0000${file.size}\u0000${file.lastModified}`;
}

/**
 * 追加文件并去重。
 *
 * 浏览器原生 multiple input 每次只返回本次选中的文件；如果直接 setFiles(incoming)，
 * 用户第二次选择会把第一批覆盖掉（看起来“没反应/文件名没变”）。这里显式累加。
 */
export function appendPhotoFiles(
  current: File[],
  incoming: File[],
  maxFiles: number,
): AppendPhotoFilesResult {
  const files = [...current];
  const seen = new Set(files.map(fileKey));
  let added = 0;
  let duplicate = 0;
  let overflow = 0;
  for (const file of incoming) {
    const key = fileKey(file);
    if (seen.has(key)) {
      duplicate += 1;
      continue;
    }
    if (files.length >= maxFiles) {
      overflow += 1;
      continue;
    }
    seen.add(key);
    files.push(file);
    added += 1;
  }
  return { files, added, duplicate, overflow };
}
