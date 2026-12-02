const paths = {
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  external: '<path d="M6 18 18 6M8 6h10v10"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  society: '<circle cx="12" cy="8" r="3"/><path d="M6 20v-1a6 6 0 0 1 12 0v1M4 16a4 4 0 0 1 2-3m14 3a4 4 0 0 0-2-3M5 6a2 2 0 0 0 0 4m14-4a2 2 0 0 1 0 4"/>',
  kids: '<path d="m12 2 2.8 6.5 7 .7-5.3 4.7 1.5 7-6-3.7-6 3.7 1.5-7L2.2 9.2l7-.7L12 2Z"/>',
  nature: '<path d="M20 4c1 10-3.5 15-9.5 15a5.5 5.5 0 0 1-5.5-5.5C5 7.5 10 5 20 4ZM4 21l10-10"/>',
  fiction: '<path d="M12 6C8.5 3.5 5 3.5 3 4v14c3-.5 6 0 9 2 3-2 6-2.5 9-2V4c-2-.5-5.5-.5-9 2Zm0 0v14"/>',
  knowledge: '<path d="M9 18h6m-5 3h4m-5-6a6 6 0 1 1 6 0v1H9v-1Z"/>',
};

export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}
