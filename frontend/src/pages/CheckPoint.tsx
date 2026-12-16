import { Example, Text } from "../components/Guide";
import PageSkeleton from "../components/PageSkeleton";
import { Button } from "@mui/material";
import { useEffect, useState } from "react";
import { CheckPointItem, ProjectItem, SubmissionItem } from "../models/types";
import { Link, useLocation, useParams } from "react-router-dom";
import ApiService from "../services/ApiService";
import { Icon } from "../components/Header";
import PaperSubmission from "../components/PaperSubmission";
import SubmissionDialog from "../components/SubmissionDialog";


function CheckPoint() {
    const [position, setPosition] = useState("");
    const [project, setProject] = useState<ProjectItem>();
    const [loadError, setLoadError] = useState(false);
    const [checkPoint, setCheckPoint] = useState<CheckPointItem>();
    const [userSubmissions, setUserSubmissions] = useState<SubmissionItem[]>();
    const [otherSubmissions, setOtherSubmissions] = useState<SubmissionItem[]>();
    const { projectId, checkPointId } = useParams();

    const [submissionDialogOpen, setSubmissionDialogOpen] = useState<boolean>(false);

    const [solutionsToggle, setSolutionsToggle] = useState<number>(0);
    const { search } = useLocation()
    const [version, setVersion] = useState(0)
    const [submissionsFailed, setSubmissionsFailed] = useState(false);
    useEffect(() => {
        let active = true;
        const projectKey = Number(projectId);
        const pointKey = Number(checkPointId);
        setProject(undefined);
        setCheckPoint(undefined);
        setUserSubmissions(undefined);
        setOtherSubmissions(undefined);
        setLoadError(false);
        setSubmissionsFailed(false);

        if (!Number.isSafeInteger(projectKey) || projectKey < 1 ||
            !Number.isSafeInteger(pointKey) || pointKey < 1) {
            setLoadError(true);
            return;
        }

        Promise.all([ApiService.getProjectById(projectKey), ApiService.getCheckPointsByProjectId(projectKey)])
            .then(([projectResponse, pointsResponse]) => {
                if (!active) return;
                const point = pointsResponse.data.find(({ id }) => id === pointKey);
                if (!point || Number(pointsResponse.headers['x-project-version']) !== projectResponse.data.version) {
                    setLoadError(true);
                    return;
                }
                setProject(projectResponse.data);
                setPosition("Этап " + (pointsResponse.data.indexOf(point) + 1) + " из " + pointsResponse.data.length);
                setCheckPoint(point);
            })
            .catch(() => { if (active) setLoadError(true); });

        return () => { active = false }
    }, [projectId, checkPointId])

    useEffect(() => {
        let active = true
        setSubmissionsFailed(false)
        ApiService.getSubmissionsByCheckPointId(Number(checkPointId))
            .then(({ data }) => {
                if (!active) return;
                setUserSubmissions(data.user_submissions);
                setOtherSubmissions(data.other_submissions);
            })
            .catch(() => { if (active) setSubmissionsFailed(true); });

        return () => { active = false; };
    }, [checkPointId, version]);

    if (loadError && (!project || !checkPoint)) return <><div role="alert">Не удалось загрузить проект. <button onClick={() => window.location.reload()}>Повторить</button></div></>;
    if (!project || !checkPoint) return <><PageSkeleton kind="checkpoint"/></>;

    const visible = solutionsToggle === 0 ? userSubmissions : otherSubmissions
    const hasOpen = userSubmissions?.some(item => item.is_visible)
    return <><main className="detail">
        <Link className="back" to={'/projects/' + projectId + search}><Icon path="M20 12H4l7-7m-7 7 7 7"/>{project.name}</Link>
        <section className="panel">
            <div className="step-info"><span className="tag">{position}</span>
                <span>Баллы за этап — {checkPoint.points}</span>{checkPoint.is_done && <strong>Пройден</strong>}
            </div>
            <h1>{checkPoint.name}</h1><Text value={checkPoint.description} />
            {project.examples?.filter(e => e.checkpoint === checkPoint.id).map(e => <Example key={e.id} example={e} />)}
        </section>
        <section className="panel">
            <div className="tabs">{['Мои решения','Решения участников'].map((title,i) =>
                <button key={title} aria-pressed={i === solutionsToggle} onClick={() => setSolutionsToggle(i)}>{title}</button>)}</div>
            {submissionsFailed ? <div role="alert">Не удалось загрузить решения. <button onClick={() => setVersion(v => v+1)}>Повторить</button></div> :
                !visible ? <PageSkeleton kind="solutions" /> : <>
                    {!visible.length && <p>{solutionsToggle ? 'Публичных решений пока нет.' : 'Добавьте файл или ссылку на код для проверки.'}</p>}
                    {visible.map(value => <PaperSubmission key={value.id} value={value} externalSubmission={solutionsToggle === 1}
                        onChange={updated => setUserSubmissions(items => items?.map(item => item.id === updated.id ? updated : item))} />)}
                    {project.status === 'published' && !solutionsToggle && !hasOpen && <Button sx={{mt:2}} variant="contained" onClick={() => setSubmissionDialogOpen(true)}>Добавить решение</Button>}
                </>}
            {submissionDialogOpen && <SubmissionDialog open submissionId={checkPoint.id}
                onClose={saved => { setSubmissionDialogOpen(false); if (saved) setVersion(v => v+1) }} />}
        </section>
    </main></>
}

export default CheckPoint
