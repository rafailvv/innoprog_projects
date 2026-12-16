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
        ApiService.getProjects()
            .then(({data}) => { if (active) setAllProjects(data); })
            .catch(() => { if (active) setFailedTabs(previous => [...previous, 0]); });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (!isAuth) return;
        let active = true;
        ApiService.getInProgressProjects()
            .then(({data}) => { if (active) setInProgressProjects(data); })
            .catch(() => { if (active) setFailedTabs(previous => [...previous, 1]); });
        ApiService.getDoneProjects()
            .then(({data}) => { if (active) setDoneProjects(data); })
            .catch(() => { if (active) setFailedTabs(previous => [...previous, 2]); });
        return () => { active = false; };
    }, [isAuth]);

    return (
        <>
            <Header changeProjectsTab={setActiveTab} />
            {failedTabs.includes(activeTab) ? (
                <div role="alert">Не удалось загрузить проекты. <button onClick={() => window.location.reload()}>Повторить</button></div>
            ) : !visibleProjects && <PageSkeleton label="Загрузка проектов" />}
            {visibleProjects?.length === 0 && (
                <main className="empty-projects" role="status">
                    <h1>{['В каталоге пока нет проектов', 'Нет проектов в работе', 'Пока нет завершённых проектов'][activeTab]}</h1>
                </main>
            )}
            {!!visibleProjects?.length && (
                <div style={{ marginBottom: '30px' }}>
                    <ProjectGrid projects={visibleProjects} name='' />
                </div>
            )}
        </>
    );
};

export default observer(AllProjects);
