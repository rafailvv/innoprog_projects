
import LoadProgress from './LoadProgress';
import './PageSkeleton.css';
import '../pages/Project.css';

type Props = { editor?: boolean; label?: string; kind?: 'list' | 'detail' | 'checkpoint' | 'comments' | 'solutions' | 'steps' };

function Bone({w, h = 14, round = false}: {w: number | string; h?: number; round?: boolean}) {
    return <span className="soft-line" style={{width: w, height: h, borderRadius: round ? 999 : undefined}} />;
}

function Catalog() {
    return <div className="cards">
        {[0,1,2,3,4,5].map(i => <div key={i} className="panel card">
            <span className="soft-line project-cover" />
            <div className="company"><Bone w={40} h={40} /><Bone w="35%" /><Bone w={70} h={28} round /></div>
            <h2><Bone w="74%" h={23} /></h2>
            <Bone w="100%" /><Bone w="90%" /><Bone w="55%" />
            <footer><Bone w={115} /><Bone w={20} h={19} /></footer>
        </div>)}
    </div>
}

function Details({kind, editor}: Props) {
    return <div className="detail pending">
        <div className="back"><Bone w={115} h={20} /></div>
        <div className={kind === 'detail' ? "panel project-intro" : "panel"}>
            {kind === 'detail' && <span className="soft-line project-cover" />}
            {kind === 'detail' ? <div className="company"><Bone w={40} h={40} /><Bone w="34%" /><Bone w={80} h={30} round /></div> :
                <Bone w={105} h={26} round />}
            {kind === 'detail' ? <div className="project-heading">
                <Bone w="82%" h={32} />
                <div className="project-actions">
                    {editor && <span className="soft-line edit-slot" />}
                    <span className="soft-line start-slot" />
                </div>
            </div> : <>
                {kind === 'checkpoint' && <div style={{display:'flex',gap:6,marginTop:16}}>
                    {[1,2,3,4,5,6].map(n=><Bone key={n} w={42} h={42}/>)}
                </div>}
                <div style={{margin:'18px 0'}}><Bone w="62%" h={42} /></div>
                {kind === 'checkpoint' ? [100,94,98,63,92,100,95,88,91,46].map((w,i)=>
                    <div key={i} style={{height:28}}><Bone w={w+'%'}/></div>) : <>
                    <Bone w="42%" h={46}/><div style={{marginTop:18}}><Bone w="100%" h={96}/></div>
                </>}
            </>}
        </div>
        <div className="panel">
            {kind === 'checkpoint' ? <div className="tabs"><Bone w={100} h={42} /><Bone w={140} h={42} /></div> :
                <h2><Bone w={135} h={25} /></h2>}
            {kind === 'detail' ? <>{[95,88,96,72,90,93,76].map(w => <div key={w} style={{height:28}}><Bone w={w+"%"} /></div>)}</> : <Solutions />}
        </div>
        {kind === 'detail' && <div className="panel">
            <h2><Bone w={156} h={25} /></h2>
            <Steps />
        </div>}
    </div>
}

function Steps() {
    return <>{[41,62,55,47].map(w => <div key={w} className="row">
        <Bone w={32} h={32} round /><Bone w={w+'%'} /><Bone w={48} />
    </div>)}</>
}

function Solutions() {
    return <div className="row"><Bone w="40%" h={20} /><Bone w={90} h={30} round /></div>
}

export default function PageSkeleton({label = 'Загрузка…', kind = 'list', editor}: Props) {
    return <div role="status" aria-busy="true" aria-label={label}>
        <LoadProgress />
        <div aria-hidden="true">
            {kind === 'list' ? <Catalog /> :
                kind === 'solutions' ? <Solutions /> :
                kind === 'steps' ? <Steps /> : <Details kind={kind} editor={editor} />}
        </div>
    </div>;
}
