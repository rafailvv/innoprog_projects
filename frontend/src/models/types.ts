export interface ProjectExample {
    id: number
    checkpoint: number
    heading: string
    explanation: string
    question: string
    answer: string
    image: string
    primary: boolean
}

export interface ProjectItem {
    examples?: ProjectExample[]
    status: 'draft' | 'published' | 'archived'
    version: number
    cover?: string
    in_progress?: boolean
    id: number
    name: string
    description: string
    price: number
    file: string
    code_structure: string
    assessment_criteria: string
    company: CompanyItem
    difficulty: Difficulty,
    users_in_progress : string,
}
export enum Difficulty {
    easy = "easy",
    medium = "medium",
    hard = "hard"
}
export interface CompanyItem {
    id: number
    name: string
    logo: string
    description: string
    url: string
    field: string
}

export interface CheckPointItem {
    id: number
    name: string
    description: string
    points: number
    project: ProjectItem
    is_done: boolean
    submitted: boolean
    needs_revision: boolean
}

export interface SubmissionItem {
    id: number
    user: UserItem
    checkpoint: CheckPointItem
    github: string
    file: string
    date_time: string
    is_visible: boolean
    accepted: boolean
    name: string
    avg_grade: number
    review_count: number
    reviewed: boolean
    reviewed_by_me: boolean
}

export interface FeedbackItem {
    id: number
    user: UserItem
    submission?: SubmissionItem
    grade: number
    editor_review: boolean
    comment: string
    date_time: string
    like: number
    dislike: number
}

export interface FeedbackRequest {
    grade: number
    comment: string
}

export interface UserItem {
    can_manage_projects?: boolean
    profile_key?: string
    id: number
    username: string
    email: string
    first_name: string
    last_name: string
    phone: string
    github: string
    telegram_username: string
    telegram_id: number
    photo_fase : string
    teacher: boolean
    position: string
}