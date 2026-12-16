import PageSkeleton from '../components/PageSkeleton';
import { Box, Button, Container, Stack, TextField, Typography } from "@mui/material"
import Header from "../components/Header"
import { useLocation, useNavigate } from "react-router-dom";
import { FeedbackItem, SubmissionItem } from "../models/types";
import { useEffect, useState } from "react";
import ApiService from "../services/ApiService";
import Feedback from "../components/Feedback";

function Submission() {
    const navigator = useNavigate();
    const submission = useLocation().state.submission as SubmissionItem;

    const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);

    const onDownload = () => {
        const link = document.createElement("a");
        link.href = submission.file;
        link.click();
    };

    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let active = true;
        setLoading(true);
        setFailed(false);
        ApiService.getFeedbacksBySubmissionId(submission.id)
            .then(({data}) => { if (active) setFeedbacks(data); })
            .catch(() => { if (active) setFailed(true); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [submission.id]);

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
                <Button onClick={onDownload} disabled={submission?.file === null} variant="contained" color="primary">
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
                    {loading ? <PageSkeleton kind="comments" label="Загрузка комментариев" /> : failed ? <div role="alert">Не удалось загрузить комментарии</div> : feedbacks.map((value) =>
                        <Feedback key={value.id} feedback={value} />
                    )}
                </Stack>


            </Container>
        </Box>
    )
}

export default Submission