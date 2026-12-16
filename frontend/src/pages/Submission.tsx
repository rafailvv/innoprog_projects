import { mediaPath } from '../http';
import PageSkeleton from '../components/PageSkeleton';
import { Box, Button, Container, Stack, TextField, Typography } from "@mui/material"
import Header from "../components/Header"
import { useParams, useNavigate } from "react-router-dom";
import { FeedbackItem, SubmissionItem } from "../models/types";
import { useEffect, useState } from "react";
import ApiService from "../services/ApiService";
import Feedback from "../components/Feedback";

function Submission() {
    const navigator = useNavigate();
    const {checkPointId, submissionId} = useParams();
    const [submission, setSubmission] = useState<SubmissionItem>();

    const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);

    const onDownload = () => {
        const file = mediaPath(submission?.file);
        if (!file) return;
        const link = document.createElement("a");
        link.href = file;
        link.click();
    };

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

    if (loading) return <><Header /><PageSkeleton kind="comments" /></>;
    if (failed || !submission) return <><Header /><div role="alert">Решение недоступно</div></>;

    return (
        <Box>
            <Header />
            <Container>
                <Button onClick={() => { navigator(-1); }}> Мои решения </Button>

                {/* <Typography variant="h4" fontWeight="bold" gutterBottom>{checkPoint?.name.toUpperCase()}</Typography> */}
                <Typography variant="h5" fontWeight={"bold"}>Название решения</Typography>
                <TextField
                    value={submission?.name}
                    disabled
                    fullWidth
                />

                <Typography variant="h5" fontWeight={"bold"}>Файл с решением</Typography>
                <Button onClick={onDownload} disabled={!mediaPath(submission?.file)} variant="contained" color="primary">
                    Скачать файл
                </Button>

                <Typography variant="h5" fontWeight={"bold"}>Ссылка на код решения</Typography>
                <TextField
                    value={submission?.github}
                    disabled
                    fullWidth
                />

                <Typography variant="h5" fontWeight={"bold"} gutterBottom>Комментарии</Typography>
                <Stack>
                    {feedbacks.map((value) =>
                        <Feedback key={value.id} feedback={value} />
                    )}
                </Stack>


            </Container>
        </Box>
    )
}

export default Submission