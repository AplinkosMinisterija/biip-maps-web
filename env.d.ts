/// <reference types="vite/client" />

interface Window {
  __screenshotBatch?: { show: (item: { place: number }) => Promise<void> };
}
