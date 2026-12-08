export interface MockDepartment {
  alpha_code: string;
  department_name: string;
}

export interface MockCourse {
  course_id: string;
  alpha_code: string;
  numeric_code: string;
  title: string;
  description: string | null;
  credit_hours: number;
}

export interface MockMajor {
  major_id: string;
  alpha_code: string;
  title: string;
  type: 'BS' | 'BA' | 'other';
  description: string;
}

export interface MockMinor {
  minor_id: string;
  alpha_code: string;
  title: string;
  description: string;
}

export interface MockPrerequisite {
  course_id: string;
  required_course_id: string;
}

export interface MockMajorRequirement {
  major_id: string;
  course_id: string;
}

export interface MockMinorRequirement {
  minor_id: string;
  course_id: string;
}

export declare const mockDepartments: MockDepartment[];
export declare const mockCourses: MockCourse[];
export declare const mockMajors: MockMajor[];
export declare const mockMinors: MockMinor[];
export declare const mockPrerequisites: MockPrerequisite[];
export declare const mockMajorRequirements: MockMajorRequirement[];
export declare const mockMinorRequirements: MockMinorRequirement[];

export declare function getPrerequisiteCourses(courseId: string): MockCourse[];
export declare function getUnlockedCourses(courseId: string): MockCourse[];
export declare function getCoursesForMajor(majorId: string): MockCourse[];
export declare function getCoursesForMinor(minorId: string): MockCourse[];
