import { ProjectItem } from '../models/types'
import ProjectCard from './ProjectCard'

export default function ProjectGrid({ projects }: { projects: ProjectItem[] }) {
    return <div className="cards">{projects.map(project => <ProjectCard key={project.id} project={project} />)}</div>
}
