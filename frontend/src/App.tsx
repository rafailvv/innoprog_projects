import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import './App.css'
import { lazy, Suspense, useState } from 'react'
import AllProjects from './pages/AllProjects'
import { createTheme, ThemeProvider } from '@mui/material'
import PageSkeleton from './components/PageSkeleton'
import Header from './components/Header'

const Register = lazy(() => import('./pages/Register'))
const Login = lazy(() => import('./pages/Login'))
const Project = lazy(() => import('./pages/Project'))
const CheckPoint = lazy(() => import('./pages/CheckPoint'))
const Submission = lazy(() => import('./pages/Submission'))

const theme = createTheme({
    palette: {
        primary: {
            main: '#9C78FF',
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
    const routers = [
        {
            path: "/",
            element: <Navigate to="/projects" />
        },
        {
            path: "/login",
            element: <Suspense fallback={<PageSkeleton kind="detail" />}><Login /></Suspense>
        },
        {
            path: "/register",
            element: <Suspense fallback={<PageSkeleton kind="detail" />}><Register /></Suspense>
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
            <RouterProvider router={router} />
        </ThemeProvider>
    )
}

export default App;
