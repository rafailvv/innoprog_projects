import { LevelBadge } from './Levels'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { mediaPath } from '../http'
import { ProjectItem } from '../models/types'
import { Icon } from './Header'

export function Company({ project }: { project: ProjectItem }) {
    const [broken, setBroken] = useState(false)
    const src = mediaPath(project.company?.logo)
    const name = project.company?.name || 'INNOPROG'
    return <div className="company">
        <span className="logo">{src && !broken ? <img src={src} alt="" onError={() => setBroken(true)} /> : name[0]}</span>
        <strong>{name}</strong>
        <LevelBadge value={project.difficulty} />
    </div>
}

export function Cover({project}: {project: ProjectItem}) {
    const src = mediaPath(project.cover)
    return <>
        {src && <img className="project-cover" src={src} loading="lazy" alt="" />}
        {project.status === 'archived' && <span className="tag">В архиве</span>}
        {project.status === 'draft' && <span className="tag">Черновик</span>}
    </>
}

export default function ProjectCard({ project }: { project: ProjectItem }) {
    return <Link className="panel card" to={'/projects/' + project.id + useLocation().search}>
        <Cover project={project} />
        <Company project={project} />
        <h2>{project.name}</h2><p>{project.description.split('\n')[0].replace(/`/g, '')}</p>
        <footer>Участников — {project.users_in_progress}<Icon path="M4 12h16 M13 5l7 7-7 7"/></footer>
    </Link>
}
