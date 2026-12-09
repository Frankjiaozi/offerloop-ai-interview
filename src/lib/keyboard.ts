export function isImeComposing(event: {
  nativeEvent?: { isComposing?: boolean };
  keyCode?: number;
}) {
  return Boolean(event.nativeEvent?.isComposing || event.keyCode === 229);
}
