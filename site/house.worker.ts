// Time the calculation inside the worker, excluding message transfer.
// Return only the series and equipment data used in the view.
import { calculate, defaults } from './house.mjs'

self.onmessage = ({ data }: MessageEvent<typeof defaults>) => {
  const start = performance.now()
  const result = calculate(data)
  self.postMessage({ ...result, elapsed: performance.now() - start })
}
