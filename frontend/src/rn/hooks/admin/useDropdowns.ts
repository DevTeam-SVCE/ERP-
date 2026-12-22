// @ts-nocheck
import { useQuery } from '@tanstack/react-query';
import { fetchDropdown, fetchSectionsBySemester, fetchSectionsByDepartmentAndSemester } from '../../services/admin/dropdownService';

// type: 'program' | 'department' | 'section' | 'semester' | 'gender'
export const useDropdown = (type) => useQuery({
  queryKey: ['dropdown', type],
  queryFn: () => fetchDropdown(type),
  staleTime: 1000 * 60 * 30, // lookups rarely change - cache for 30 min
});

export const useSectionsBySemester = (semesterId) => useQuery({
  queryKey: ['dropdown', 'sections', semesterId],
  queryFn: () => fetchSectionsBySemester(semesterId),
  enabled: !!semesterId,
  staleTime: 0,
  gcTime: 0,
});

// Sections of one department in one semester: only fetched once both are chosen.
export const useSectionsByDepartmentAndSemester = (departmentId, semesterId) => useQuery({
  queryKey: ['dropdown', 'sections', departmentId, semesterId],
  queryFn: () => fetchSectionsByDepartmentAndSemester(departmentId, semesterId),
  enabled: !!departmentId && !!semesterId,
  staleTime: 0,
  gcTime: 0,
});
