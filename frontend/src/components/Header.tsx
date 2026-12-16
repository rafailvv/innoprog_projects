import { mediaPath } from '../http';
import { useContext, useState } from 'react';
import { Context } from '../main';
import { observer } from 'mobx-react-lite';
import { Button, Avatar, Typography, Tabs, Tab, AppBar, Toolbar, Box, Snackbar } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import logo from '../assets/logo_innoprog_projects.svg';

function Header({ changeProjectsTab, disabledTabs }: { changeProjectsTab?: (tab: number) => void, disabledTabs?: boolean }) {
    const { store } = useContext(Context);
    const navigator = useNavigate();
    const { profile, restoring, isAuth } = store;
    const [activeTab, setActiveTab] = useState(0);
    return (
        <AppBar position="static" color="default" sx={{ m: 0 }} style={{
            // display: 'flex',
            // alignItems: 'center',
            // justifyContent: 'space-between',
            // padding: '10px',
            marginBottom: '20px',
            // marginTop: '20px',
        }}>
            <Toolbar sx={{ p: '5px', flexWrap: 'wrap', gap: 1, minWidth: 0 }}>
                <Button onClick={() => navigator('/projects')} sx={{flexShrink:0,p:0}}>
                    <img src={logo} alt="Logo" style={{ height: '50px', width: '140px', objectFit: 'contain' }} />
                </Button>
                <Box visibility={store.isAuth ? 'visible' : 'hidden'} sx={{ display:isAuth || restoring ? 'block' : 'none', flexGrow: 1, minWidth:0, order:{xs:3,md:0}, width:{xs:'100%',md:'auto'} }}>
                    <Tabs
                        value={activeTab}
                        aria-label="project tabs"
                        variant="scrollable"
                        scrollButtons="auto"
                        onChange={(_, newValue) => {
                            setActiveTab(newValue);
                            changeProjectsTab ? changeProjectsTab(newValue) : navigator('/projects');
                        }}
                    >
                        <Tab label="Каталог" disabled={disabledTabs} />
                        <Tab label="В процессе" disabled={disabledTabs} />
                        <Tab label="Завершённые" disabled={disabledTabs} />
                    </Tabs>
                </Box>
                {!profile ? (
                    <Box aria-hidden="true" className="soft-line" sx={{width: 78, height: 20, ml: 'auto', display: {xs: 'none', sm: 'block'}}} />
                ) : (
                    <Typography sx={{ ml: 'auto', maxWidth: '25vw', display: {xs: 'none', sm: 'block'} }} noWrap variant="h6">
                        {profile.first_name || profile.username}
                    </Typography>
                )}
                <Box sx={{ flexGrow: 0, ml: {xs: 'auto', sm: 0} }}>
                    <Avatar
                        alt={store.isAuth ? profile?.first_name : "Programmer"}
                        src={mediaPath(profile?.photo_fase)}
                        sx={{width:{xs:44,sm:60},height:{xs:44,sm:60},borderRadius:'50%',border:'1px solid',flexShrink:0}}
                    />
                </Box>
                <Button aria-busy={store.signingOut} disabled={!profile || store.signingOut}
                    sx={{width: 104, visibility: profile ? 'visible' : 'hidden'}}
                    onClick={() => store.logout()}>
                    {store.signingOut ? 'Выход…' : 'Выйти'}
                </Button>
                <Snackbar open={store.logoutFailed} message="Не удалось выйти. Попробуйте ещё раз." />
            </Toolbar>

            <div style={{ display: 'flex', alignItems: 'center' }}>

            </div>
        </AppBar>
    );
}

export default observer(Header);
