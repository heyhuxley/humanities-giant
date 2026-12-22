export function shouldShowGiantImage(input: { saveData: boolean; imageFailed: boolean }): boolean {
  return !input.saveData && !input.imageFailed;
}

export function giantDataHidden(hidden: boolean): 'true' | 'false' {
  return hidden ? 'true' : 'false';
}
