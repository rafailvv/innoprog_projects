import { CatalogLevels } from './components/Levels'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import '@fontsource-variable/manrope'
import './App.css'
import { lazy, Suspense, useContext } from 'react'
import { Context } from './main'
import { observer } from 'mobx-react-lite'
import { idFailed, idStart, signedOut } from './http'
import logo from './assets/logo_innoprog_projects.svg'
import AllProjects, { Banner } from './pages/AllProjects'
import { Button, useMediaQuery, createTheme, ThemeProvider } from '@mui/material'
import PageSkeleton from './components/PageSkeleton'
import Header from './components/Header'

const Project = lazy(() => import('./pages/Project'))
const CheckPoint = lazy(() => import('./pages/CheckPoint'))
const Submission = lazy(() => import('./pages/Submission'))

const makeTheme = (dark: boolean) => createTheme({
    typography: { fontFamily: '"Manrope Variable", system-ui, sans-serif', button: {textTransform:'none', fontWeight:750} },
    shape: {borderRadius: 12},
    palette: {
        primary: {main:'#9c78ff', contrastText:'#ffffff', light:'rgba(156,120,255,.1)'},
        mode: dark ? 'dark' : 'light',
        text: {primary:dark?'#f5f5fc':'#212136',secondary:dark?'#b7bbce':'#65697e'},
        background: {paper:dark?'#1e202d':'#fff',default:dark?'#14151e':'#f6f7fb'},
    },
    components: {
        MuiButton: {defaultProps: {disableElevation:true}},
        MuiPaper: {defaultProps:{elevation:0}},
        MuiDialog: {defaultProps:{fullWidth:true,maxWidth:'sm'}},
    },
});

const themes = { dark: makeTheme(true), light: makeTheme(false) }
function App() {
    const theme = themes[useMediaQuery('(prefers-color-scheme: dark)') ? 'dark' : 'light']
    const { store } = useContext(Context)
    const loggedOut = location.pathname === signedOut || store.signingOut && !store.profile
    return (
        <ThemeProvider theme={theme}>
            {loggedOut || idFailed || (!store.restoring && !store.isAuth) ? (
                <main className="session-page">
                    <img width="220" height="80" src={logo} alt="INNOPROG Projects" />
                    {loggedOut || idFailed ? <>
                        <h1>{idFailed ? 'Не удалось войти через INNOPROG ID' : 'Вы вышли из Проектов'}</h1>
                        <Button variant="contained" href={idStart}>Войти через INNOPROG ID</Button>
                    </> : <>
                        <h1 role="alert">Не удалось проверить вход</h1>
                        <Button variant="contained" onClick={() => store.checkAuth()}>Повторить</Button>
                    </>}
                </main>
            ) : <BrowserRouter><Header />
                <Suspense fallback={<Pending />}>
                    {store.isAuth ? <Routes>
                        <Route path="/projects" element={<AllProjects />} />
                        <Route path="/projects/:projectId" element={<Project />} />
                        <Route path="/projects/:projectId/:checkPointId" element={<CheckPoint />} />
                        <Route path="/projects/:projectId/:checkPointId/:submissionId" element={<Submission />} />
                        <Route path="*" element={<Navigate to="/projects" replace />} />
                    </Routes> : <Pending />}
                </Suspense>
            </BrowserRouter>}
        </ThemeProvider>
    )
}

function Pending() {
    const { pathname, search } = useLocation()
    const depth = pathname.split('/').filter(Boolean).length
    return depth > 1 ? <PageSkeleton kind={depth === 2 ? 'detail' : depth === 3 ? 'checkpoint' : 'comments'} /> :
        <main><Banner />{search.includes('tab=') || search.includes('view=') ? <PageSkeleton /> :
            <CatalogLevels>{() => <PageSkeleton />}</CatalogLevels>}</main>
}

export default observer(App)
