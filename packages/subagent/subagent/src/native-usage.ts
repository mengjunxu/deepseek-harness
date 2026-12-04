/** Validate the numeric fields shared by external executor usage reports. */
import { z } from 'zod'

/** Safe integer token counts. Provider extensions are excluded from the parsed value. */
export const nativeTokenTotals = z.object({
  inputTokens: z.int().nonnegative(),
  outputTokens: z.int().nonnegative(),
  totalTokens: z.int().nonnegative(),
})
