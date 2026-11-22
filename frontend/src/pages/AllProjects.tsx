import { useContext, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Grid, Skeleton, Typography } from '@mui/material';
import { observer } from 'mobx-react-lite';
import Header from '../components/Header';
import ProjectGrid from '../components/ProjectGrid';
import { Context } from '../main';
import { ProjectItem } from '../models/types';
import ApiService from '../services/ApiService';

const tabs = [
    { load: ApiService.getProjects, empty: 'В каталоге пока нет проектов' },
    { load: ApiService.getInProgressProjects, empty: 'У вас пока нет проектов в процессе' },
    { load: ApiService.getDoneProjects, empty: 'У вас пока нет завершённых проектов' },
];

type ProjectList =
    | { state: 'loading' }
    | { state: 'error' }
    | { state: 'ready'; projects: ProjectItem[] };

function ProjectCatalog({ restoring }: { restoring: boolean }) {
    const [activeTab, setActiveTab] = useState(0);
    const [lists, setLists] = useState<Record<number, ProjectList | undefined>>({});
    const pending = useRef(new Set<number>());
    const list = lists[activeTab];

    useEffect(() => {
        if (restoring || list || pending.current.has(activeTab)) return;
        pending.current.add(activeTab);
        setLists(current => ({ ...current, [activeTab]: { state: 'loading' } }));
        tabs[activeTab].load().then(({ data }) => {
            if (!Array.isArray(data)) throw new Error('Invalid project list');
            setLists(current => ({ ...current, [activeTab]: { state: 'ready', projects: data } }));
        }).catch(() => {
            setLists(current => ({ ...current, [activeTab]: { state: 'error' } }));
        }).finally(() => {
            pending.current.delete(activeTab);
        });
    }, [activeTab, list, restoring]);

    return (
        <>
            <Header changeProjectsTab={setActiveTab} />
            <Box component="main" sx={{ px: 2, pb: 4 }}>
                {(!list || list.state === 'loading') && (
                    <Grid container justifyContent="center" spacing={2} role="status" aria-label="Загрузка проектов">
                        {[0, 1, 2].map(index => (
                            <Grid item xs={12} sm="auto" key={index} aria-hidden="true">
                                <Box sx={{
                                    width: 250, maxWidth: '100%', height: 350, mx: 'auto', p: 2,
                                    border: '1px solid #e8def5', borderRadius: 3, bgcolor: '#faf7ff',
                                    display: 'flex', flexDirection: 'column', boxSizing: 'border-box',
                                }}>
                                    <Skeleton variant="rounded" width="72%" height={22} animation={false} />
                                    <Box sx={{ my: 2, display: 'grid', rowGap: 1 }}>
                                        <Skeleton variant="rounded" width="100%" height={12} animation={false} />
                                        <Skeleton variant="rounded" width="91%" height={12} animation={false} />
                                        <Skeleton variant="rounded" width="65%" height={12} animation={false} />
                                    </Box>
                                    <Skeleton variant="rounded" width="48%" height={34} animation={false} />
                                    <Box sx={{ mt: 'auto', display: 'flex', gap: 1 }}>
                                        {[0, 1, 2].map(chip => (
                                            <Skeleton key={chip} variant="rounded" width={50} height={21}
                                                animation={false} sx={{ borderRadius: 99 }} />
                                        ))}
                                    </Box>
                                </Box>
                            </Grid>
                        ))}
                    </Grid>
                )}
                {list?.state === 'error' && (
                    <Alert severity="error" sx={{ maxWidth: 520, mx: 'auto' }}
                        action={<Button color="inherit" size="small" onClick={() => {
                            setLists(current => ({ ...current, [activeTab]: undefined }));
                        }}>Повторить</Button>}>
                        Не удалось загрузить список проектов
                    </Alert>
                )}
                {list?.state === 'ready' && (
                    list.projects.length
                        ? <ProjectGrid projects={list.projects} name="" />
                        : <Typography role="status" align="center">{tabs[activeTab].empty}</Typography>
                )}
            </Box>
        </>
    );
}

export default observer(function AllProjects() {
    const { store } = useContext(Context);
    return <ProjectCatalog
        key={store.isAuth ? `user:${store.user.id ?? ''}` : 'guest'}
        restoring={!store.isAuth && Boolean(localStorage.getItem('token'))}
    />;
});
