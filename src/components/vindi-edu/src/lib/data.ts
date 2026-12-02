export const IMAGES = {
  hero: 'https://d64gsuwffb70l.cloudfront.net/6a2932995ad494037450c66d_1781085341978_4e25292e.png',
  teacher1: 'https://d64gsuwffb70l.cloudfront.net/6a2932995ad494037450c66d_1781085370745_3118b562.png',
  teacher2: 'https://d64gsuwffb70l.cloudfront.net/6a2932995ad494037450c66d_1781085426422_753cf9b9.png',
  student1: 'https://d64gsuwffb70l.cloudfront.net/6a2932995ad494037450c66d_1781085449650_ed7e7e4f.jpg',
  student2: 'https://d64gsuwffb70l.cloudfront.net/6a2932995ad494037450c66d_1781085446994_5ad6fa07.jpg',
  sports: 'https://d64gsuwffb70l.cloudfront.net/6a2932995ad494037450c66d_1781085484140_8f64b9e2.png',
  building: 'https://d64gsuwffb70l.cloudfront.net/6a2932995ad494037450c66d_1781085524647_e6ad7249.png',
};

export type Role = 'super' | 'admin' | 'teacher' | 'student' | 'parent';

export const ROLES: { id: Role; name: string; desc: string; color: string }[] = [
  { id: 'super', name: 'Super Administrator', desc: 'Manage all registered schools & platform', color: 'from-purple-600 to-indigo-600' },
  { id: 'admin', name: 'School Administrator', desc: 'Run your school operations & academics', color: 'from-blue-600 to-cyan-600' },
  { id: 'teacher', name: 'Teacher Portal', desc: 'Classes, attendance & AI teaching assistant', color: 'from-emerald-600 to-teal-600' },
  { id: 'student', name: 'Student Portal', desc: 'Homework, tests, results & AI tutor', color: 'from-amber-500 to-orange-600' },
  { id: 'parent', name: 'Parent Portal', desc: 'Track your child & pay school fees', color: 'from-rose-500 to-pink-600' },
];

export const CLASSES = [
  { name: 'Grade 4 Blue', teacher: 'Mrs. Chanda', students: 40, subjects: ['Mathematics', 'English', 'Science', 'Social Studies'], attendance: 95, homework: 3, tests: 2, color: 'bg-blue-500' },
  { name: 'Grade 5 Red', teacher: 'Mr. Banda', students: 38, subjects: ['Mathematics', 'English', 'Science', 'ICT'], attendance: 92, homework: 2, tests: 1, color: 'bg-red-500' },
  { name: 'Grade 6 Green', teacher: 'Ms. Phiri', students: 42, subjects: ['Mathematics', 'English', 'Biology', 'Geography'], attendance: 97, homework: 4, tests: 3, color: 'bg-emerald-500' },
  { name: 'Grade 3 Yellow', teacher: 'Mrs. Mwale', students: 35, subjects: ['Mathematics', 'English', 'Science'], attendance: 90, homework: 1, tests: 0, color: 'bg-amber-500' },
  { name: 'Grade 7 Purple', teacher: 'Mr. Tembo', students: 44, subjects: ['Mathematics', 'English', 'Chemistry', 'Physics'], attendance: 88, homework: 5, tests: 2, color: 'bg-purple-500' },
  { name: 'Grade 2 Orange', teacher: 'Ms. Zulu', students: 30, subjects: ['Numeracy', 'Literacy', 'Creative Arts'], attendance: 96, homework: 2, tests: 1, color: 'bg-orange-500' },
];

export const STUDENTS = [
  { name: 'John Mumba', status: 'present' },
  { name: 'Mary Lungu', status: 'absent' },
  { name: 'Peter Sakala', status: 'late' },
  { name: 'Grace Mwape', status: 'present' },
  { name: 'David Chola', status: 'present' },
  { name: 'Esther Banda', status: 'present' },
  { name: 'Joseph Phiri', status: 'late' },
  { name: 'Ruth Daka', status: 'present' },
];

export const EVENTS = [
  { title: 'Sports Day 2026', img: IMAGES.sports, desc: 'Our learners participated in athletics, football and netball. A wonderful day of teamwork and school spirit!', likes: 248, comments: 32, date: '2 days ago' },
  { title: 'New Science Block Opening', img: IMAGES.building, desc: 'We proudly opened our brand new science laboratory complex equipped with modern facilities.', likes: 156, comments: 19, date: '1 week ago' },
  { title: 'Grade 7 Graduation Ceremony', img: IMAGES.hero, desc: 'Congratulations to our graduating class! Streamed live on VindiStream for all parents to watch.', likes: 412, comments: 87, date: '2 weeks ago' },
];

export const ANNOUNCEMENTS = [
  { title: 'PTA Meeting This Friday', body: 'All parents are invited to the term PTA meeting at 14:00 in the main hall.', time: '1h ago' },
  { title: 'Mid-Term Exams Begin Monday', body: 'Please ensure learners are well prepared. Timetable is on the portal.', time: '5h ago' },
  { title: 'School Fees Reminder', body: 'Term 1 fees are due by the 15th. Pay via the parent portal.', time: '1d ago' },
];

export const SUBJECTS_RESULTS = [
  { subject: 'Mathematics', score: 84, grade: 'A' },
  { subject: 'English', score: 76, grade: 'B' },
  { subject: 'Science', score: 91, grade: 'A+' },
  { subject: 'Social Studies', score: 68, grade: 'C' },
  { subject: 'ICT', score: 88, grade: 'A' },
];

export const PLANS = [
  { name: 'Basic', price: 'K499', period: '/month', features: ['Student management', 'Attendance tracking', 'Homework module', 'School announcements'], color: 'border-gray-200' },
  { name: 'Professional', price: 'K1,299', period: '/month', features: ['Everything in Basic', 'AI Teacher Assistant', 'AI Student Tutor', 'Online Testing', 'Parent Portal'], color: 'border-blue-500 ring-2 ring-blue-500', popular: true },
  { name: 'Enterprise', price: 'K2,999', period: '/month', features: ['Everything in Pro', 'Live Streaming & TV Channel', 'Marketplace', 'VindiPay Integration', 'Advanced Analytics'], color: 'border-purple-500' },
];

export const VINDISTREAM = [
  { title: 'Morning Assembly Live', type: 'Live', viewers: '1.2k', img: IMAGES.hero },
  { title: 'Graduation 2026', type: 'Replay', viewers: '8.4k', img: IMAGES.building },
  { title: 'Cultural Day Highlights', type: 'Video', viewers: '3.1k', img: IMAGES.sports },
  { title: 'Photosynthesis Documentary', type: 'Educational', viewers: '5.6k', img: IMAGES.student1 },
];

export const LIBRARY = [
  { title: 'Grade 5 Maths Workbook', type: 'Book' },
  { title: '2025 Past Papers - Science', type: 'Past Paper' },
  { title: 'English Grammar Notes', type: 'Notes' },
  { title: 'Biology Audio Lessons', type: 'Audio' },
  { title: 'History Revision Guide', type: 'Book' },
  { title: 'Chemistry Practical Videos', type: 'Video' },
];
