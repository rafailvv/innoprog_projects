
import LoadProgress from './LoadProgress';
import './PageSkeleton.css';

type Props = { label?: string; kind?: 'list' | 'detail' | 'checkpoint' | 'comments' | 'solutions' };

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

function Details({kind}: Props) {
    return <div className="detail pending">
        <div className="back"><Bone w={115} h={20} /></div>
        <div className="panel">
            {kind === 'detail' && <span className="soft-line project-cover" />}
            {kind === 'detail' ? <div className="company"><Bone w={40} h={40} /><Bone w="34%" /><Bone w={80} h={30} round /></div> :
                <Bone w={105} h={26} round />}
            <div style={{margin:'18px 0'}}><Bone w="62%" h={42} /></div>
            {kind === 'detail' ? <Bone w={207} h={46} /> : <Bone w="74%" h={22} />}
        </div>
        <div className="panel">
            {kind === 'checkpoint' ? <div className="tabs"><Bone w={100} h={42} /><Bone w={140} h={42} /></div> :
                <h2><Bone w={135} h={25} /></h2>}
            {kind === 'detail' ? <><Bone w="95%" /><br/><Bone w="74%" /></> : <Solutions />}
        </div>
        {kind === 'detail' && <div className="panel">
            <h2><Bone w={156} h={25} /></h2>
            {[41,69,55].map(w => <div key={w} className="row"><Bone w={32} h={32} round /><Bone w={w+'%'} /></div>)}
        </div>}
    </div>
}

function Solutions() {
    return <div className="row"><Bone w="40%" h={20} /><Bone w={90} h={30} round /></div>
}

export default function PageSkeleton({label = 'Загрузка…', kind = 'list'}: Props) {
    return <div role="status" aria-busy="true" aria-label={label}>
        <LoadProgress />
        <div aria-hidden="true">
            {kind === 'list' ? <Catalog /> :
                kind === 'solutions' ? <Solutions /> :
                <Details kind={kind} />}
        </div>
    </div>;
}
