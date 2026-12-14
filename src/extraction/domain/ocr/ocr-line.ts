// What an OCR engine reads of an image: lines of words, with boxes and confidences.
/** In pixels of the image that was read, `y` growing downwards. */
export interface PixelBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface OcrSymbol {
  readonly text: string;
  readonly box: PixelBox;
}

export interface OcrWord {
  readonly text: string;
  /** 0 to 100. */
  readonly confidence: number;
  readonly box: PixelBox;
  /** Its characters, if the engine gives them. */
  readonly symbols: readonly OcrSymbol[];
}

export interface OcrLine {
  readonly box: PixelBox;
  readonly words: readonly OcrWord[];
}
