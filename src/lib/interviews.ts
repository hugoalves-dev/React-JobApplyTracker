import { isProgress } from '@/lib/stages'
import type { Stage } from '@/types'

// Entering (or moving within) the human-contact part of the funnel only asks for confirmation:
// neither a stage nor a scheduled flag proves attendance.
export function requiresInterviewConfirmation(previous: Stage | null | undefined, next: Stage) {
  return next !== previous && isProgress(next)
}
