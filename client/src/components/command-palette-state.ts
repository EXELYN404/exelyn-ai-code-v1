export const COMMAND_PALETTE_EVENT = 'exelyn-ai:command-palette'

export function openCommandPalette() {
  window.dispatchEvent(new CustomEvent(COMMAND_PALETTE_EVENT))
}
