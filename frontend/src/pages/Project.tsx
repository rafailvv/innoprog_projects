import { mediaPath } from '../http';
import PageSkeleton from "../components/PageSkeleton";
import { Box, Button, Chip, Container, List, ListItemButton, ListItemIcon, ListItemText, Typography } from "@mui/material";
import { useContext, useEffect, useState } from 'react';
import DoneIcon from '@mui/icons-material/Done';
import { CheckPointItem, ProjectItem } from '../models/types';
import { useNavigate } from 'react-router-dom';
import ApiService from '../services/ApiService';
import Header from '../components/Header';
import { Circle } from '@mui/icons-material';
import PaperElement from '../components/PaperElement';
import { Context } from '../main';


enum ProjectStatus {
    NOTSTARTED,
    INPROCESS,
    DONE,
}

function Project() {
    // const checkPoints = 4;
    const [checkPoints, setCheckPoints] = useState<CheckPointItem[]>()
    const [project, setProject] = useState<ProjectItem>();
    const [loadError, setLoadError] = useState(false);

    const [executionStatus, setExecutionStatus] = useState<ProjectStatus>(ProjectStatus.NOTSTARTED);
    const navigator = useNavigate();
    const { store } = useContext(Context)
    
    useEffect(() => {
        const projectId = window.location.pathname.split("/").pop();
        if (!projectId) return;
        ApiService.getProjectById(parseInt(projectId)).then(response => setProject(response.data)).catch(err => {console.error(err); setLoadError(true);})
        ApiService.getCheckPointsByProjectId(parseInt(projectId)).then(response => {
            setCheckPoints(response.data);
            let projectStatus = 0;
            for (const point of response.data) {
                if(!point.is_done) {
                    projectStatus = 1;
                }
            }
            if(projectStatus == 0 && response.data.length > 0) {
                projectStatus = 2;
            }
            setExecutionStatus(projectStatus);
        }).catch(() => setLoadError(true))
    }, [])
    // console.log(project)
    // console.log(checkPoints)


    function routeChange(id: number) {
        return () => navigator(String(id));
    }

    const [sending, setSending] = useState(false);
    const toggleExecution = async () => {
        if (sending) return;
        setSending(true);
        try {
            try {
                if (project == null) return;
                if (executionStatus == 0) {
                    const response = await ApiService.postProjectExecution(project.id)
                    console.log(response);
                    setExecutionStatus(1);
                } else {
                    const response = await ApiService.deleteProjectExecution(project.id)
                    console.log(response);
                    setExecutionStatus(0);
                }
            } catch (error) {
                console.error(error);
            }
        } finally {
            setSending(false);
        }
    }

    if (loadError) return <><Header/><div role="alert">Не удалось загрузить проект. <button onClick={() => window.location.reload()}>Повторить</button></div></>;
    if (!project || !checkPoints) return <><Header/><PageSkeleton kind="detail"/></>;

    return (
        <Box>
            <Header />
            <Container>
                <Button onClick={() => { navigator('/projects'); }}> Все Проекты</Button>

                <Box display={'flex'} alignItems={'center'}>
                    <Circle
                        color={["disabled", "warning", "success"][executionStatus] as any}
                        sx={{ mr: 1 }} />
                    <Typography mr={2} variant='h4' fontWeight="bold">{project?.name.toUpperCase()}</Typography>
                    <Chip color='primary' label={project?.difficulty} size='medium' />
                    <Box component={'img'} onLoad={event => event.currentTarget.classList.add('loaded-image')} src={mediaPath(project?.company.logo)} alt="Logo" style={{ marginLeft: 'auto', height: '50px', width: 'min(20vw, 140px)', objectFit: 'contain' }} />
                </Box>
                <Box display={'flex'} m={2} >
                    <Button
                        disabled={!store.isAuth || sending} aria-busy={sending}
                        sx={{ flex: 1, mr: 2 }}
                        variant={executionStatus == 0 ? 'contained' : 'outlined'}
                        onClick={toggleExecution}
                    >
                        {sending ? 'Отправляем…' : executionStatus == 0 ? 'Начать выполнение' : 'Отменить выполнение'}
                    </Button>
                    <Button disabled={!store.isAuth}
                    sx={{ flex: 1, ml: 2 }} variant='contained' onClick={() => { navigator('/projects/create'); }}>Решения других разработчииков</Button>
                </Box>


                <PaperElement title='Описание' description={project?.description} />

                <PaperElement title='Чек-поинты'>
                    <List>
                        {checkPoints?.map((value) => <ListItemButton key={value.id} onClick={routeChange(value.id)}>
                            <ListItemIcon>
                                <DoneIcon color={value.is_done ? 'success' : 'warning'}></DoneIcon>
                            </ListItemIcon>
                            <ListItemText primary={value.name} />
                        </ListItemButton>)}
                    </List>
                </PaperElement>

                <PaperElement title='Структура' description={project?.code_structure} />

                <PaperElement title='Критерии оценивания' description={project?.assessment_criteria} />

                <PaperElement title='О заказчике' description={project?.company.description} />
            </Container>
        </Box>
    );
}

export default Project;