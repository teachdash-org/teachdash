import type { HomeworkStatus } from '../api/studentHomework'
import type { IconName } from '../ui/icons'
import type { StatusTone } from '../ui/StatusMessage'

// The badge of each homework status. `toDo`: the student still has to act, so a past due date is said to be overdue.
export const STATUS = {
  new: {
    label: 'homework.status.new',
    icon: 'todo',
    tone: 'neutral',
    toDo: true,
  },
  'on review': {
    label: 'homework.status.onReview',
    icon: 'send',
    tone: 'neutral',
    toDo: false,
  },
  returned: {
    label: 'homework.status.returned',
    icon: 'todo',
    tone: 'neutral',
    toDo: true,
  },
  completed: {
    label: 'homework.status.completed',
    icon: 'right',
    tone: 'success',
    toDo: false,
  },
} satisfies Record<
  HomeworkStatus,
  { label: string; icon: IconName; tone: StatusTone; toDo: boolean }
>
