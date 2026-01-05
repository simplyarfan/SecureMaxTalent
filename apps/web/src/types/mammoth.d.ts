declare module "mammoth" {
  interface ConvertResult {
    value: string;
    messages: Array<{
      type: string;
      message: string;
    }>;
  }

  interface ConvertOptions {
    buffer?: Buffer;
    path?: string;
    arrayBuffer?: ArrayBuffer;
  }

  function convertToHtml(options: ConvertOptions): Promise<ConvertResult>;
  function extractRawText(options: ConvertOptions): Promise<ConvertResult>;

  export { convertToHtml, extractRawText, ConvertResult, ConvertOptions };
  export default { convertToHtml, extractRawText };
}
