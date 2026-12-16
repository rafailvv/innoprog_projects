import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import './App.css'
import { lazy, Suspense, useContext, useState } from 'react'
import { Context } from './main'
import { observer } from 'mobx-react-lite'
import { idFailed, idStart, signedOut } from './http'
import logo from './assets/logo_innoprog_projects.svg'
import AllProjects from './pages/AllProjects'
import { Button, createTheme, ThemeProvider } from '@mui/material'
import PageSkeleton from './components/PageSkeleton'
import Header from './components/Header'

const Project = lazy(() => import('./pages/Project'))
const CheckPoint = lazy(() => import('./pages/CheckPoint'))
const Submission = lazy(() => import('./pages/Submission'))

const theme = createTheme({
    palette: {
        primary: {
            main: '#9c78ff',
            contrastText: '#ffffff',
            light: '#EDE1FF'
        },
    },
    components: {
        MuiButton: {
            styleOverrides: {
                contained: {
                    borderRadius: 8
                },
                outlined: {
                    borderRadius: 8
                }
            }
        },
        MuiDialog: {
            styleOverrides: {
                paper: {
                    borderRadius: 10
                }
            }
        },
        MuiTextField: {
            styleOverrides: {
                root: {
                    backgroundColor: '#EDE1FF',
                    marginBottom: '4px',
                    [`& fieldset`]: {
                        borderRadius: 8,
                    },
                }
            }
        },
        MuiDialogTitle: {
            styleOverrides: {
                root: {
                    fontWeight: 'bold',
                }
            }
        }
    }
});

function App() {
    const { store } = useContext(Context)
    const loggedOut = location.pathname === signedOut || store.signingOut && !store.profile
    const routers = [
        {
            path: "/",
            element: <Navigate to="/projects" />
        },
        {
            path: "/projects",
            element: <AllProjects />
        },
        {
            path: "/projects/:projectId",
            element: <Suspense fallback={<><Header /><PageSkeleton kind="detail" /></>}><Project /></Suspense>
        },
        {
            path: "/projects/:projectId/:checkPointId",
            element: <Suspense fallback={<><Header /><PageSkeleton kind="checkpoint" /></>}><CheckPoint /></Suspense>
        },
        {
            path: "/projects/:projectId/:checkPointId/:submissionId",
            element: <Suspense fallback={<><Header /><PageSkeleton kind="comments" /></>}><Submission /></Suspense>
        },
        {
            path: "*",
            element: <Navigate to="/projects" />
        }
    ]
    const [router] = useState(() => createBrowserRouter(routers))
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
            ) : !store.isAuth ? <>
                <div aria-hidden="true" className="session-header">
                    <img width="140" height="50" src={logo} alt="" />
                    <span className="soft-line" />
                </div>
                <PageSkeleton kind={location.pathname.startsWith('/projects/') ? 'detail' : 'list'} label="Проверяем вход" />
            </> : <RouterProvider router={router} />}
        </ThemeProvider>
    )
}

export default observer(App);
