/** multer 默认按 latin1 解释文件名，中文名需要转回 UTF-8。 */
export function decodeOriginalName(name: string): string {
  if (!/[\u0080-\u00ff]/.test(name)) return name;
  return Buffer.from(name, "latin1").toString("utf8");
}
