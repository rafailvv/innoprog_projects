import { useContext, useEffect, useState } from 'react';
import { Context } from '../main';
import { observer } from 'mobx-react-lite';
import { Button, Avatar, Typography, Tabs, Tab, AppBar, Toolbar, Box, Skeleton } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import logo from '../assets/logo_innoprog_projects.svg';
import { UserItem } from "../models/types.ts";
import ApiService from "../services/ApiService.ts";


function Header({ changeProjectsTab, disabledTabs }: { changeProjectsTab?: (tab: number) => void, disabledTabs?: boolean }) {
    const { store } = useContext(Context);
    const navigator = useNavigate();
    const [profile, setProfile] = useState<UserItem | null>(null);
    const [profilePending, setProfilePending] = useState(true);
    const [activeTab, setActiveTab] = useState(0);
    const isAuthenticated = store.isAuth;
    const restoring = !isAuthenticated && Boolean(localStorage.getItem('token'));
    useEffect(() => {
        setProfile(null);
        setProfilePending(true);
        if (!isAuthenticated) return;
        let active = true;
        ApiService.getProfile().then(({ data }) => {
            if (active) setProfile(data);
        }).catch(() => {}).finally(() => {
            if (active) setProfilePending(false);
        });
        return () => { active = false; };
    }, [isAuthenticated]);

    const handleLoginClick = () => {
        navigator('/login');
    };

    return (
        <AppBar position="static" color="default" sx={{ m: 0 }} style={{
            // display: 'flex',
            // alignItems: 'center',
            // justifyContent: 'space-between',
            // padding: '10px',
            marginBottom: '20px',
            // marginTop: '20px',
        }}>
            <Toolbar sx={{ p: '5px', flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
                <Button onClick={() => navigator('/projects')} sx={{ p: 1 }}>
                    <Box component="img" src={logo} alt="INNOPROG Projects" sx={{ height: { xs: 36, sm: 50 } }} />
                </Button>
                <Box sx={{
                    display: isAuthenticated ? 'block' : 'none',
                    order: { xs: 3, sm: 0 }, minWidth: 0, width: { xs: '100%', sm: 'auto' }, flexGrow: 1
                }}>
                    <Tabs
                        value={activeTab}
                        aria-label="Проекты"
                        variant="fullWidth"
                        sx={{ '& .MuiTab-root': { minWidth: 0, px: 1 } }}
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
                <Box sx={{ ml: 'auto', mr: 1, minWidth: 0 }}>
                    {isAuthenticated || restoring ? (
                        profile ? <Typography variant="h6" noWrap>{profile.first_name}</Typography> :
                            (restoring || profilePending) && <Skeleton variant="text" width={86} animation={false} aria-hidden="true" />
                    ) : <Button onClick={handleLoginClick}>Авторизироваться</Button>}
                </Box>
                <Box sx={{ flexGrow: 0 }}>
                    <Avatar
                        alt={store.isAuth ? profile?.first_name : "Programmer"}
                        src={profile?.photo_fase}
                        sx={{ width: { xs: 38, sm: 60 }, height: { xs: 38, sm: 60 }, border: '1px solid' }}
                    />
                </Box>
            </Toolbar>

            <div style={{ display: 'flex', alignItems: 'center' }}>

            </div>
        </AppBar>
    );
}

export default observer(Header);
