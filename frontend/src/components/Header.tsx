import { useContext, useLayoutEffect, useState } from 'react'
import { Context } from '../main'
import { observer } from 'mobx-react-lite'
import { Dialog, DialogContent, DialogTitle, Snackbar, useMediaQuery } from '@mui/material'
import { Link, useLocation } from 'react-router-dom'
import logo from '../assets/logo_innoprog_projects.svg'
import { mediaPath } from '../http'

export const sections = [
    { label: 'Каталог', to: '/projects', icon: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z' },
    { label: 'В процессе', to: '/projects?tab=active', icon: 'M12 3a9 9 0 1 1-9 9 M3.6 8.5l.5-1 M6.6 4.8l1-.6 M12 7v5l3 2' },
    { label: 'Завершённые', to: '/projects?tab=done', icon: 'M21 12a9 9 0 1 1-9-9q3 0 5 1.5 M8 11l4 4 9-10' },
]

export function sectionOf(search: string) {
    const tab = new URLSearchParams(search).get('tab')
    return tab === 'active' ? 1 : tab === 'done' ? 2 : 0
}

export function Icon({ path }: { path: string }) {
    return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.85" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={path}/></svg>
}

function Header() {
    const { store } = useContext(Context)
    const { profile, portrait } = store
    const [broken, setBroken] = useState('')
    const location = useLocation()
    const mobile = useMediaQuery('(max-width: 650px)')
    const [expanded, setExpanded] = useState(false)
    useLayoutEffect(() => {
        setExpanded(false)
    }, [location.key])
    const check = profile?.teacher || profile?.can_manage_projects
    const active = location.pathname === '/reviews' ? -1 : sectionOf(location.search)
    const view = new URLSearchParams(location.search).get('view')
    useLayoutEffect(() => {
        window.scrollTo(0, 0)
    }, [location.pathname, active, view])
    const name = portrait?.name || (profile?.first_name !== 'Участник' && profile?.first_name) || 'Мой профиль'
    const photo = portrait?.photo || mediaPath(profile?.photo_fase)
    const initials = name.split(' ').slice(0, 2).map(part => part[0]).join('').toUpperCase()
    const identity = profile && portrait !== undefined ? <>
        <span className="portrait" aria-hidden="true">{photo && photo !== broken
            ? <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(photo)} />
            : name === 'Мой профиль' ? <Icon path="M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0"/> : initials}</span>
        <span className="username" title={name}>{name}</span>
    </> : <><span className="portrait soft-line"/><span className="username soft-line"/></>
    const exit = <button type="button" className="exit" title="Выйти" aria-label="Выйти" disabled={!profile || store.signingOut}
        aria-busy={store.signingOut} onClick={() => store.logout()}>
        {!store.signingOut && <Icon path="M10 4H4v16h6 M9 12h12 M16 7l5 5-5 5"/>}
        {mobile && (store.signingOut ? 'Выходим…' : 'Выйти из Проектов')}
    </button>
    return <header className="top"><div className="top-inner">
        <Link to="/projects" className="brand"><img src={logo} alt="INNOPROG Projects" /></Link>
        <nav className={check ? "with-reviews" : undefined} aria-label="Разделы проектов">{sections.map(({label, icon, to}, index) =>
            <Link key={to} to={to} aria-current={index === active ? 'page' : undefined}>
                <Icon path={icon}/>{label}
            </Link>)}
            {check && <Link to="/reviews" aria-current={active === -1 ? 'page' : undefined}>
                <Icon path="M8 5H5v16h14V5h-3M9 3h6v4H9zM8 14l3 3 5-6"/>Проверка
            </Link>}
        </nav>
        {mobile ? <>
            <button type="button" className="account" aria-haspopup="dialog" aria-expanded={expanded}
                aria-label={'Профиль — ' + name} disabled={!profile} onClick={() => setExpanded(true)}>
                {identity}<Icon path="m6 9 6 6 6-6" />
            </button>
            <Dialog open={expanded} onClose={() => setExpanded(false)} aria-labelledby="account-title">
                <DialogTitle id="account-title">INNOPROG ID
                    <button className="dialog-close" aria-label="Закрыть" onClick={() => setExpanded(false)}>×</button>
                </DialogTitle>
                <DialogContent>
                    <div className="profile-summary">{identity}</div>
                    {!portrait && <button className="row" onClick={() => void store.refreshPortrait()}>Обновить профиль</button>}
                    {exit}
                </DialogContent>
            </Dialog>
        </> : <div className="account">{identity}{exit}</div>}
        <Snackbar open={store.logoutFailed} message="Не удалось выйти. Попробуйте ещё раз" />
    </div></header>
}

export default observer(Header)
