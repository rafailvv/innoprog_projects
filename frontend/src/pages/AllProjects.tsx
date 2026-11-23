import { FC, useContext, useEffect, useState } from 'react';
import ProjectGrid from '../components/ProjectGrid';
import { Context } from '../main';
import { observer } from 'mobx-react-lite';
import ApiService from '../services/ApiService';
import { ProjectItem } from '../models/types';
import PageSkeleton from '../components/PageSkeleton';
import Header from '../components/Header';

const AllProjects: FC = () => {
    const [allProjects, setAllProjects] = useState<ProjectItem[]>();
    const [doneProjects, setDoneProjects] = useState<ProjectItem[]>();
    const [inProgressProjects, setInProgressProjects] = useState<ProjectItem[]>();
    const [activeTab, setActiveTab] = useState(0);
    const [failedTabs, setFailedTabs] = useState<number[]>([]);
    const { store } = useContext(Context);
    const isAuth = store.isAuth;
    const visibleProjects = isAuth ? [allProjects, inProgressProjects, doneProjects][activeTab] : allProjects;

    useEffect(() => {
        let active = true;
        const loadTab = (tab: number, request: Promise<{ data: ProjectItem[] }>, onSuccess: (projects: ProjectItem[]) => void) => {
            request.then(({ data }) => { if (active) onSuccess(data); })
                .catch(() => { if (active) setFailedTabs(previous => [...previous, tab]); });
        };

        setFailedTabs([]);
        setActiveTab(0);
        setAllProjects(undefined);
        setDoneProjects(undefined);
        setInProgressProjects(undefined);
        loadTab(0, ApiService.getProjects(), setAllProjects);
        if (isAuth) {
            loadTab(1, ApiService.getInProgressProjects(), setInProgressProjects);
            loadTab(2, ApiService.getDoneProjects(), setDoneProjects);
        }

        return () => { active = false; };
    }, [isAuth]);

    return (
        <>
            <Header key={String(isAuth)} changeProjectsTab={setActiveTab} />
            {failedTabs.includes(activeTab) ? (
                <div role="alert">Не удалось загрузить проекты. <button onClick={() => window.location.reload()}>Повторить</button></div>
            ) : !visibleProjects && <PageSkeleton label="Загрузка проектов" />}
            {!!visibleProjects?.length && (
                <div style={{ marginBottom: '30px' }}>
                    <ProjectGrid projects={visibleProjects} name='' />
                </div>
            )}
        </>
    );
};

export default observer(AllProjects);
