import { useContext, useEffect, useState } from 'react';
import { Context } from '../main';
import { observer } from 'mobx-react-lite';
import { Button, Avatar, Typography, Tabs, Tab, AppBar, Toolbar, Box } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import logo from '../assets/logo_innoprog_projects.svg';
import { UserItem } from "../models/types.ts";
import ApiService from "../services/ApiService.ts";


function Header({ changeProjectsTab, disabledTabs }: { changeProjectsTab?: (tab: number) => void, disabledTabs?: boolean }) {
    const { store } = useContext(Context);
    const navigator = useNavigate();
    const [profile, setProfile] = useState<UserItem | null>(null);
    const [activeTab, setActiveTab] = useState(0);
    useEffect(() => {
        const fetchData = async () => {
            try {
                const profile = await ApiService.getProfile();
                setProfile(profile.data);
                console.log(profile);
            } catch (error) {
                console.error('Failed to fetch projects', error);
            }
        };

        fetchData();
    }, [store]);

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
            <Toolbar sx={{ p: '5px', flexWrap: 'wrap', gap: 1, minWidth: 0 }}>
                <Button onClick={() => navigator('/projects')} sx={{flexShrink:0,p:0}}>
                    <img src={logo} alt="Logo" style={{ height: '50px', width: '140px', objectFit: 'contain' }} />
                </Button>
                <Box visibility={store.isAuth ? 'visible' : 'hidden'} sx={{ display:store.isAuth ? 'block' : 'none', flexGrow: 1, minWidth:0, order:{xs:3,md:0}, width:{xs:'100%',md:'auto'} }}>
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
                {(store.isAuth && profile !== null) ? (
                    <>
                        <Typography
                            sx={{ mr: '15px' }}
                            variant='h6'
                        >
                            {profile.first_name}
                        </Typography>
                    </>
                ) : (
                    <>
                        <Button onClick={handleLoginClick} sx={{ml:'auto',fontSize:{xs:12,sm:14}}}>Авторизироваться</Button>
                    </>
                )}
                <Box sx={{ flexGrow: 0 }}>
                    <Avatar
                        alt={store.isAuth ? profile?.first_name : "Programmer"}
                        src={profile?.photo_fase}
                        sx={{width:{xs:44,sm:60},height:{xs:44,sm:60},borderRadius:'50%',border:'1px solid',flexShrink:0}}
                    />
                </Box>
            </Toolbar>

            <div style={{ display: 'flex', alignItems: 'center' }}>

            </div>
        </AppBar>
    );
}

export default observer(Header);
