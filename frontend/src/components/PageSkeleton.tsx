import { Container, Grid, Typography } from '@mui/material';
import LoadProgress from './LoadProgress';
import './PageSkeleton.css';

type Props = { label?: string; kind?: 'list' | 'detail' | 'checkpoint' | 'comments' | 'solutions' };

function Bone({w, h = 14, round = false}: {w: number | string; h?: number; round?: boolean}) {
    return <span className="soft-line" style={{width: w, height: h, borderRadius: round ? 999 : undefined}} />;
}

function Catalog() {
    return <>
        <Typography variant="h4" gutterBottom />
        <Grid container spacing={2} sx={{justifyContent: 'center'}}>
            {Array.from({length: 8}, (_, i) =>
                <Grid item xs="auto" key={i}>
                    <div className="project-preview">
                        <div className="preview-center"><Bone w={i % 2 ? '68%' : '84%'} h={21} /></div>
                        <div className="preview-description">
                            <Bone w={85} h={16} />
                            <Bone w="100%" /><Bone w="96%" /><Bone w={i % 2 ? '52%' : '74%'} />
                            <Bone w={110} h={16} />
                            <div className="preview-center"><Bone w={110} h={36} /></div>
                        </div>
                        <div className="preview-center">
                            {[50, 74, 50].map((w, index) => <Bone key={index} w={w} h={24} round />)}
                        </div>
                        <div className="preview-center"><Bone w={122} /></div>
                    </div>
                </Grid>
            )}
        </Grid>
    </>;
}

function Details({checkpoint}: {checkpoint: boolean}) {
    const actions = <div className="preview-actions"><Bone w="100%" h={37} /><Bone w="100%" h={37} /></div>;
    return <Container>
        <div className="preview-back"><Bone w={108} /></div>
        <div className="preview-row preview-title">
            <Bone w={24} h={24} round /><Bone w="38%" h={32} />
            {!checkpoint && <><Bone w={70} h={32} round /><Bone w="14%" h={44} /></>}
        </div>
        {!checkpoint && actions}
        <div className="preview-panel"><Bone w={128} h={23} /><Bone w="82%" h={18} /></div>
        {checkpoint ? <>{actions}<Solutions /></> : <>
            <div className="preview-panel">
                <Bone w={146} h={23} />
                {[34, 46, 31].map(w => <div key={w} className="preview-row preview-stage">
                    <Bone w={20} h={20} round /><Bone w={w + '%'} h={16} />
                </div>)}
            </div>
            <div className="preview-panel"><Bone w={115} h={23} /><Bone w="64%" h={18} /></div>
        </>}
    </Container>;
}

function Solutions() {
    return <div className="preview-row preview-solution">
        <Bone w={34} h={32} round /><Bone w={40} h={19} round /><Bone w="32%" h={16} />
    </div>;
}

function Comment() {
    return <div className="preview-panel">
        <div className="preview-row preview-user">
            <Bone w={50} h={50} round />
            <div><Bone w={112} h={23} /><Bone w={144} /></div>
            <Bone w={58} h={62} />
        </div>
        <Bone w={164} h={22} />
        <Bone w="67%" h={18} />
        <Bone w={160} />
        <div className="preview-row">
            <Bone w={48} h={26} round /><Bone w={48} h={26} round />
        </div>
    </div>;
}

export default function PageSkeleton({label = 'Загрузка…', kind = 'list'}: Props) {
    return <div role="status" aria-busy="true" aria-label={label}>
        <LoadProgress />
        <div aria-hidden="true">
            {kind === 'list' ? <Catalog /> :
                kind === 'comments' ? <Comment /> :
                kind === 'solutions' ? <Solutions /> :
                <Details checkpoint={kind === 'checkpoint'} />}
        </div>
    </div>;
}
