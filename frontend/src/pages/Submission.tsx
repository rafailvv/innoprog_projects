import { mediaPath } from '../http';
import PageSkeleton from '../components/PageSkeleton';

import { useParams, useLocation, Link } from "react-router-dom";
import { FeedbackItem, SubmissionItem } from "../models/types";
import { useEffect, useState } from "react";
import ApiService from "../services/ApiService";
import Feedback from "../components/Feedback";

function Submission() {
    const { search } = useLocation();
    const {projectId, checkPointId, submissionId} = useParams();
    const [submission, setSubmission] = useState<SubmissionItem>();

    const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);

    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let active = true;
        setLoading(true);
        setFailed(false);
        setSubmission(undefined);
        Promise.all([
            ApiService.getSubmissionsByCheckPointId(Number(checkPointId)),
            ApiService.getFeedbacksBySubmissionId(Number(submissionId))
        ]).then(([solutions, feedback]) => {
                if (!active) return;
                const current = solutions.data.user_submissions.find(item => item.id === Number(submissionId));
                if (!current) throw new Error('Submission unavailable');
                setSubmission(current);
                setFeedbacks(feedback.data);
            })
            .catch(() => { if (active) setFailed(true); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [checkPointId, submissionId]);

    if (loading) return <><PageSkeleton kind="comments" /></>;
    if (failed || !submission) return <><div role="alert">Решение недоступно</div></>;

    const file = mediaPath(submission.file)
    return <><main className="detail">
        <Link className="back" to={'/projects/' + projectId + '/' + checkPointId + search}>← Мои решения</Link>
        <section className="panel">
            <span className="tag">{submission.accepted ? 'Принято' : 'Решение'}</span>
            <h1>{submission.name}</h1>
            {file && <a href={file} download>Скачать файл</a>}
            {/^https?:\/\//i.test(submission.github) && <a href={submission.github} target="_blank" rel="noreferrer">Открыть код ↗</a>}
        </section>
        <h2>Комментарии</h2>
        {!feedbacks.length && <p className="panel">Комментарии появятся после проверки решения.</p>}
        {feedbacks.map(value => <Feedback key={value.id} feedback={value} />)}
    </main></>
}

export default Submission
