// @ts-nocheck
import axiosInstance from '../../api/axiosInstance';

export const fetchDropdown = async (type) => {
  const response = await axiosInstance.get(`/dropdown/${type}`);
  return response.data; // array of { id, name }
};

export const fetchSectionsBySemester = async (semesterId) => {
  const response = await axiosInstance.get(`/dropdown/sections/${semesterId}`);
  return response.data;
};

// A student's section must belong to the student's department (backend z_039).
export const fetchSectionsByDepartmentAndSemester = async (departmentId, semesterId) => {
  const response = await axiosInstance.get(`/dropdown/sections/${semesterId}`, { params: { departmentId } });
  return response.data;
};
