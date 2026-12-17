import { AxiosResponse } from "axios";
import $api from "../http";
import {
    CheckPointItem,
    CompanyItem,
    FeedbackItem,
    FeedbackRequest,
    ProjectItem,
    SubmissionItem,
    UserItem
} from "../models/types";

export default class ApiService {
    static async logout(): Promise<void> {
        await $api.post('/logout/', undefined, {timeout: 10000});
    }

    static async getProjects(): Promise<AxiosResponse<ProjectItem[]>> {
        return $api.get('/project/all/');
    }
    static async getHotProjects(): Promise<AxiosResponse<ProjectItem[]>> {
        return $api.get('/project/hot/')
    }
    static async getDoneProjects(): Promise<AxiosResponse<ProjectItem[]>> {
        return $api.get('/project/done/')
    }
    static async getInProgressProjects(): Promise<AxiosResponse<ProjectItem[]>> {
        return $api.get('/project/in-progress/')
    }
    static async getProfile(): Promise<AxiosResponse<UserItem>> {
        return $api.get('/profile/', {timeout: 10000});
    }
    static async getProjectById(id: number): Promise<AxiosResponse<ProjectItem>> {
        return $api.get(`/project/${id}/`)
    }
    static async getCheckPointsByProjectId(id: number): Promise<AxiosResponse<CheckPointItem[]>> {
        return $api.get(`/checkpoint/${id}/`)
    }
    static async getCompanyById(id: number): Promise<AxiosResponse<CompanyItem>> {
        return $api.get(`/company/${id}/`)
    }
    static async getSubmissionsByCheckPointId(id: number): Promise<AxiosResponse<{user_submissions: SubmissionItem[], other_submissions: SubmissionItem[]}>> {
        return $api.get(`/submission/${id}/`)
    }
    static async getMyReview(id: number) {
        return $api.get<{submission: SubmissionItem, feedback: FeedbackItem[]}>('/feedback/' + id + '/?detail=mine')
    }
    static async getFeedbacksBySubmissionId(id: number): Promise<AxiosResponse<FeedbackItem[]>> {
        return $api.get(`/feedback/${id}/`)
    }
    static async postSubmissionByCheckPointId(id: number, github: string, name: string, file?: File, replaces?: number): Promise<AxiosResponse<SubmissionItem>> {
        const formData = new FormData();
        if (github) formData.append("github", github);
        if (replaces) formData.append("replaces", String(replaces));
        formData.append("name", name);
        
        if (file) {
            formData.append("file", file);
        }
    
        return $api.post(`/submission/${id}/`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
    }

    static async postLikeByFeedbackId(id: number, value: number): Promise<AxiosResponse<FeedbackItem>> {
        return $api.post(`/feedback/like/${id}/`, {"value": value})
    }
    static async postDislikeByFeedbackId(id: number, value: number): Promise<AxiosResponse<FeedbackItem>> {
        return $api.post(`/feedback/dislike/${id}/`, {"value": value})
    }
    static async postFeedbackBySubmissionId(id: number, feedbackRequest: FeedbackRequest): Promise<AxiosResponse<FeedbackItem>> {
        return $api.post(`/feedback/${id}/`, {"grade": feedbackRequest.grade, "comment": feedbackRequest.comment})
    }

    static async postProjectExecution(id: number): Promise<AxiosResponse<ProjectItem>> {
        return $api.post(`/project/execution/${id}/`)
    }
    static async deleteProjectExecution(id: number): Promise<AxiosResponse<ProjectItem>> {
        return $api.delete(`/project/execution/${id}/`)
    }
    static async postSubmissionOpen(id: number): Promise<AxiosResponse<SubmissionItem>> {
        return $api.post(`/submission/open/${id}/`)
    }
    static async postSubmissionClose(id: number): Promise<AxiosResponse<SubmissionItem>> {
        return $api.post(`/submission/close/${id}/`)
    }
}
