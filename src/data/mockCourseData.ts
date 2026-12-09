/**
 * Course Database and Schema Definitions
 * Scraped and synchronized from official UNC Charlotte Course Records (Banner SSB).
 * Tables mirrored: departments, courses, majors, minors, major_requirements, minor_requirements, prerequisites.
 */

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

export const mockDepartments: MockDepartment[] = [
  {
    "alpha_code": "ITSC",
    "department_name": "Computer Science"
  },
  {
    "alpha_code": "ITIS",
    "department_name": "Software and Information Systems"
  },
  {
    "alpha_code": "ITCS",
    "department_name": "Computer Science Advanced & AI"
  },
  {
    "alpha_code": "MATH",
    "department_name": "Mathematics and Statistics"
  },
  {
    "alpha_code": "STAT",
    "department_name": "Statistics"
  },
  {
    "alpha_code": "DTSC",
    "department_name": "Data Science"
  },
  {
    "alpha_code": "DSBA",
    "department_name": "Data Science and Analytics"
  },
  {
    "alpha_code": "ENGR",
    "department_name": "Engineering Systems"
  },
  {
    "alpha_code": "ITAI",
    "department_name": "Artificial Intelligence"
  },
  {
    "alpha_code": "PSYC",
    "department_name": "Psychological Science"
  },
  {
    "alpha_code": "BINF",
    "department_name": "Bioinformatics and Genomics"
  },
  {
    "alpha_code": "BIOL",
    "department_name": "Biological Sciences"
  },
  {
    "alpha_code": "CHEM",
    "department_name": "Chemistry"
  },
  {
    "alpha_code": "HCAI",
    "department_name": "Human-Centered Artificial Intelligence"
  },
  {
    "alpha_code": "PHYS",
    "department_name": "Physics and Optical Science"
  }
];

export const mockCourses: MockCourse[] = [
  {
    "course_id": "c-dsba-6100",
    "alpha_code": "DSBA",
    "numeric_code": "6100",
    "title": "Big Data Analytics for Competitive Advantage",
    "description": "An introduction to the use of big data as a strategic resource. A focus is placed on integrating the knowledge of analytics tools with an understanding of how companies leverage data analytics to gain strategic advantage. A case approach is used to emphasize hands-on learning and a real-world view of big data analytics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-dtsc-1302",
    "alpha_code": "DTSC",
    "numeric_code": "1302",
    "title": "Data and Society",
    "description": "An introduction to data acquisition, models, and analytic methods for interpreting data and developing hypotheses in the context of the interdisciplinary field of Critical Data Studies. Critical Data Studies seeks to track, analyze, and transform the use of large data sets across a variety of domains, including the health sciences, security and surveillance technologies, social media, marketing and business, government and public policy, and other uses of aggregative and algorithmic data science. With resources from Critical Data Studies, students learn how to use statistical methods/tools and scripting programming languages to explore social problems and the ethical implications of collecting and using tabular data.",
    "credit_hours": 3
  },
  {
    "course_id": "c-engr-1241",
    "alpha_code": "ENGR",
    "numeric_code": "1241",
    "title": "ENGR 1241",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-engr-1302",
    "alpha_code": "ENGR",
    "numeric_code": "1302",
    "title": "Logic and Computational Problem Solving",
    "description": "An immersive project-oriented course where students explore real-world engineering problems, develop methodologies for solving problems logically and with computational tools, and validate solutions. A modern programming language is introduced. With a grade of C or above.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itai-2153",
    "alpha_code": "ITAI",
    "numeric_code": "2153",
    "title": "Introduction to Artificial Intelligence and Ethics",
    "description": "A practical introduction to artificial intelligence, emphasizing both the development of AI applications and the ethical considerations inherent in their deployment. Students will engage in hands-on projects using a high-level programming language and accessible open-source AI tools and APIs. They will explore key machine learning concepts, including supervised, reinforcement learning and generative AI, while also critically analyzing ethical challenges, including explainability and trustworthiness of AI systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itai-5153",
    "alpha_code": "ITAI",
    "numeric_code": "5153",
    "title": "Introduction to Artificial Intelligence and Ethics",
    "description": "A practical introduction to artificial intelligence, emphasizing AI Literacy and the ethical considerations inherent in the development and deployment of AI applications. Students will engage in hands-on (Service /Design/Development) projects using a high-level programming language and accessible open-source AI tools and APIs. They will explore key machine learning concepts, including supervised, reinforcement learning, and generative AI, while also critically analyzing ethical challenges, including explainability and trustworthiness of AI systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-1101",
    "alpha_code": "ITCS",
    "numeric_code": "1101",
    "title": "Intro to Computer Concepts",
    "description": "Introductory course that gives an overview of computer hardware and software. Primary emphasis is on productivity software (word processing, spreadsheet, and graphical presentation). These applications are taught through a series of projects/assignments. Aspects of Internet research are also covered.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-1102",
    "alpha_code": "ITCS",
    "numeric_code": "1102",
    "title": "Adv Internet Concepts",
    "description": "An advanced study of the Internet environment designed for any student who is familiar with office productivity tools and a user of Internet technologies; it addresses advanced concepts of computer literacy. Topics include: concepts of website design and how to evaluate websites; proper use of synchronous and asynchronous communication tools (e.g., chat, email, IM); issues of copyright and cyber-ethics; using the Internet to do research; and publishing via the Internet. Other topics may be added to keep the content current and relevant. Students complete extensive Internet-oriented projects to demonstrate mastery of the skills discussed in class.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-1215",
    "alpha_code": "ITCS",
    "numeric_code": "1215",
    "title": "ITCS 1215",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-1301",
    "alpha_code": "ITCS",
    "numeric_code": "1301",
    "title": "Introduction to the Financial Services Industry",
    "description": "An overview of the financial services industry, including such areas as the industry components; regulatory considerations and their impact; and relations with other institutions.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-1610",
    "alpha_code": "ITCS",
    "numeric_code": "1610",
    "title": "ITCS 1610",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-1712",
    "alpha_code": "ITCS",
    "numeric_code": "1712",
    "title": "Intro to Comp Science (Honors)",
    "description": "Introduction to algorithmic problem solving using high level programming languages. Basic programming concepts (decision making, iteration, subroutines) and data types (atomic and aggregates) will be taught in C++ and Java. Advanced concepts such as pointers, references, and polymorphism will be explored.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-2050",
    "alpha_code": "ITCS",
    "numeric_code": "2050",
    "title": "Topics in Computer Science",
    "description": "Topics in computer science selected to supplement the regular course offerings at the 2000 level.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itcs-2116",
    "alpha_code": "ITCS",
    "numeric_code": "2116",
    "title": "C Programming",
    "description": "A study of the programming language C. Data types, operators, functions, program structure, file I/O, storage classes, exceptions, concurrent programming, and the preprocessor.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-2215",
    "alpha_code": "ITCS",
    "numeric_code": "2215",
    "title": "Design & Analysis Algorithms",
    "description": "Introduction to the design and analysis of algorithms. Design techniques: divide-and-conquer, greedy approach, dynamic programming. Algorithm analysis: asymptotic notation, recurrence relation, time space complexity and tradeoffs. Study of sorting, searching, hashing, and graph algorithms.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-2301",
    "alpha_code": "ITCS",
    "numeric_code": "2301",
    "title": "Financial Services Computing Environment",
    "description": "The objective is for the student to gain insights on several key components in financial computing environments and the enabling technologies.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3050",
    "alpha_code": "ITCS",
    "numeric_code": "3050",
    "title": "Topics in Computer Science",
    "description": "Topics in computer science selected to supplement the regular course offerings at the 3000 level.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itcs-3112",
    "alpha_code": "ITCS",
    "numeric_code": "3112",
    "title": "Design and Implementation of Object-Oriented Systems",
    "description": "In-depth exploration of object-oriented programming and system development. Topics include: evolution of object-oriented methodology; concept of the object-oriented approach; object-oriented programming languages; object-oriented analysis and design; the design of software for reuse; and incremental software development.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3120",
    "alpha_code": "ITCS",
    "numeric_code": "3120",
    "title": "Introduction to Interactive Computer Graphics",
    "description": "Introduction to graphics hardware; raster algorithms; event-based programming; shader programming; anti-aliasing methods; matrix algebra for change of coordinates and 2D geometric transformations; 2D viewing transformation and clipping; 2D curves and 2D splines.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3134",
    "alpha_code": "ITCS",
    "numeric_code": "3134",
    "title": "Digital Image Processing",
    "description": "Overview of fundamentals of image acquisition, representation, enhancement, segmentation, reconstruction, analysis and recognition. Image generation, viewing and perception; image transformations using the Fourier transform; spatial operations and filtering (spatial and frequency domain); image coding; lossless and lossy compression; boundary and region based segmentation; thresholding and classification; boundary and regional image descriptors; matching and neural networks; shape numbers.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3143",
    "alpha_code": "ITCS",
    "numeric_code": "3143",
    "title": "Operating Systems",
    "description": "Introduction to multiprogramming operating systems. Process synchronization and management of memory, devices, and files; performance evaluation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3152",
    "alpha_code": "ITCS",
    "numeric_code": "3152",
    "title": "Symbolic Programming",
    "description": "Basic concepts of symbolic programming, including selected topics in artificial intelligence, heuristic searching, symbolic algebra, language parsing, and theorem proving.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3153",
    "alpha_code": "ITCS",
    "numeric_code": "3153",
    "title": "Intro Artificial Intelligence",
    "description": "Basic AI-related math fundamentals and AI concepts. Topics include: probability theory and information theory; basic search/problem-solving methods, such as uninformed search, informed search, adversarial search, local search, and constraint satisfaction problem; knowledge representation and reasoning, like propositional logic and inference; probabilistic reasoning such as Bayesian networks, sampling, and decision networks; sequential decision, such as Markov decision processes and reinforcement learning; and machine learning.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3156",
    "alpha_code": "ITCS",
    "numeric_code": "3156",
    "title": "Introduction to Machine Learning",
    "description": "Introduction to the machine learning pipeline of data collection, feature creation, algorithms, and evaluation for classification and regression based on the fundamental foundations on Linear Algebra, Probability Theory, and Optimization. The course covers basic concepts, such as training, validation, overfitting, and error rates in addition to commonly used machine learning algorithms, such as linear regression, perceptrons, naive Bayes, logistic regression, neural networks, dimensionality reduction, clustering, and reinforcement learning.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3162",
    "alpha_code": "ITCS",
    "numeric_code": "3162",
    "title": "Introduction to Data Mining",
    "description": "The key objectives of this course are two-fold: (1) to teach the basic concepts of data mining and (2) to provide extensive hands-on experience in applying the concepts to real-world business applications. Topics include: Data Collection, Data Preprocessing, Data Exploration, Feature Engineering, Prediction Model, Clustering, Association Analysis, Graph/Network Analysis, Text Mining and Social Media Analysis, and Anomaly Detection.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3166",
    "alpha_code": "ITCS",
    "numeric_code": "3166",
    "title": "Intro to Computer Networks",
    "description": "An in-depth exploration of the principles and technologies that underpin contemporary computer networks and their vital part in today's IT landscape for seamless communication, data sharing, and the growth of emerging technologies. Key elements include: Study of packet communications; Analysis of OSI layered architectures; Study of flow and congestion control protocols at the transport layer; Investigation of routing protocols at the network layer. Students will examine the fundamental concepts and evolving aspects of network technology, including Software-Defined Networking, the provision of AI as a service, the Internet of Things (IoT), and Edge-Computing Networks, along with their practical applications in shaping smart futures (smart cities, smart transportation, smart retail, smart healthcare, and smart manufacturing). Topics Include: Basics of Internet, Network Layer Protocols, Transport Layer Protocols, Application Layer Protocols, Wireless Networking, Emerging Topics on Smart Networked System.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3190",
    "alpha_code": "ITCS",
    "numeric_code": "3190",
    "title": "Introduction to Cloud Computing for Data Analysis",
    "description": "Introduction to the principles of cloud computing for data science applications. Focuses on distributed computing, and algorithms for scalable data processing. Topics include: parallel processing, information retrieval, knowledge discovery in databases, web search, computational advertising, and scientific data analysis. Students are expected to bring their laptops to class.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-3211",
    "alpha_code": "ITCS",
    "numeric_code": "3211",
    "title": "Computing Leaders Team Projects",
    "description": "A service-learning course that builds upon the leadership concepts from ITSC 3610 through focused hands-on experience with service-learning projects. Students work in teams to apply computing technologies, knowledge and skills to serve community needs.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itcs-3212",
    "alpha_code": "ITCS",
    "numeric_code": "3212",
    "title": "Computing Leaders Team Projects",
    "description": "A service-learning course that builds upon the leadership concepts from ITSC 3610 through focused hands-on experience with service-learning projects. Companion course to ITCS 3211; students in this course serve as team leaders for the team projects undertaken by students in ITCS 3211. Students lead teams to apply computing technologies, knowledge, and skills to serve community needs.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itcs-3216",
    "alpha_code": "ITCS",
    "numeric_code": "3216",
    "title": "Intro to Cognitive Science",
    "description": "Interdisciplinary introduction to the science of the mind. Broad coverage of such topics as philosophy of mind, human memory processes, reasoning and problem solving, artificial intelligence, language processing (human and machine), neural structures and processes, and vision.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4010",
    "alpha_code": "ITCS",
    "numeric_code": "4010",
    "title": "Topics in Computer Science",
    "description": "Topics in computer science selected to supplement the regular course offerings at the 4000 level.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itcs-4101",
    "alpha_code": "ITCS",
    "numeric_code": "4101",
    "title": "Introduction to Natural Language Processing",
    "description": "Natural Language Processing (NLP) is a branch of Artificial Intelligence (AI) concerned with developing computer systems that can analyze or generate natural language. This course introduces the main concepts and techniques underlying widely used NLP applications such as text classification, machine translation, question answering, or conversational AI. Topics include: Linguistic analysis tasks, including tokenization, word representations, syntactic and semantic parsing, and coreference resolution; string processing and regular expressions; machine learning models for text processing, including recurrent neural networks and Transformer; language models (LM); ethical considerations and limitations of NLP models.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4102",
    "alpha_code": "ITCS",
    "numeric_code": "4102",
    "title": "Programming Languages",
    "description": "Formal definition of programming languages, including specification of syntax and semantics. Evolution of programming languages and language design principles. Structural organization, control structures, data structures and types, name visibility, binding times, parameter passing modes, subroutines, co-routines, and tasks. Functional programming, list processing, logic programming, object-oriented programming systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4114",
    "alpha_code": "ITCS",
    "numeric_code": "4114",
    "title": "Real World Algorithms",
    "description": "Basic and advanced algorithms foundational to computer science. In particular, the course will tie each algorithm with a real-world problem or application, thereby illustrating its relevance and importance in solving complex and challenging problems. Algorithms will span the topics of sorting, searching, geometric and graph algorithms. Algorithm implementation and testing will involve datasets from a variety of application domains.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4120",
    "alpha_code": "ITCS",
    "numeric_code": "4120",
    "title": "ITCS 4120",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4121",
    "alpha_code": "ITCS",
    "numeric_code": "4121",
    "title": "Information Visualization",
    "description": "Information visualization concepts, theories, design principles, popular techniques, evaluation methods, and information visualization applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4122",
    "alpha_code": "ITCS",
    "numeric_code": "4122",
    "title": "Visual Analytics",
    "description": "Introduces the new field of visual analytics, which provides tools for the interactive visual analysis of large and complex data sets in many application areas. Topics include: visual representation, perception, the analysis process, critical thinking, data transformations, color, interaction, and applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4123",
    "alpha_code": "ITCS",
    "numeric_code": "4123",
    "title": "Visualization & Visual Commun",
    "description": "Understanding the relatively technical field of visualization from the point of view of visual communication; this course draws connections with photography, design, illustration, aesthetics, and art. Both technical and theoretical aspects of the various fields are covered, and the connections between them are investigated.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4124",
    "alpha_code": "ITCS",
    "numeric_code": "4124",
    "title": "Advanced 3D Computer Graphics",
    "description": "Introduction to 3D transforms, 3D viewing and visibility algorithms; local illumination models; texture mapping; 3D surfaces; advanced lighting models; geometric modeling techniques and procedural geometry methods.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4125",
    "alpha_code": "ITCS",
    "numeric_code": "4125",
    "title": "Introduction to Virtual Reality and Augmented Reality",
    "description": "Introduces the basic technologies of virtual and augmented reality (VR/AR). Students learn the diverse topics of VR/AR, learn and practice core skills to develop basic VR/AR programs, and learn example VR/AR applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4141",
    "alpha_code": "ITCS",
    "numeric_code": "4141",
    "title": "Computer Organization and Architecture",
    "description": "Exploration of the design, organization, and performance characteristics of modern computer systems, focusing on processing units, memory systems, and interconnects. Students will study the architectures and microarchitectures of the Central Processing Unit (CPU), Graphic Processing Unit (GPU), and Tensor Processing Unit (TPU), hardware and software threading and synchronization in CPU and GPU, memory and caching mechanisms; principles of locality of software programs; virtual memory and address translation; and system interconnects linking processors, memory, storage, and accelerators. The course also covers discrete memory systems and the role of accelerator architectures in offloading computation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4145",
    "alpha_code": "ITCS",
    "numeric_code": "4145",
    "title": "Parallel Programming",
    "description": "Parallelism is the driving force behind a wide range of applications, including database systems, web browsers, video games and Artificial Intelligence. This course introduces how to program such devices to get the most performance for your applications. Topics include: Dependency analysis; Parallel task decomposition; Shared memory parallel programming techniques; Performance analysis both theoretical and empirical; Concurrency control; Accelerator programming. S",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4150",
    "alpha_code": "ITCS",
    "numeric_code": "4150",
    "title": "Mobile Robotics",
    "description": "An introduction to basic concepts and techniques used in mobile robotics. Topics include: mobile robot hardware, sensors and sensor data processing, planning and control, robot architectures, localization and mapping, path planning, and mobile robot applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4151",
    "alpha_code": "ITCS",
    "numeric_code": "4151",
    "title": "Intelligent Robotics",
    "description": "General introduction to spatial descriptions and transformations, and manipulator position and motion. More study on robot planning, programming, sensing, vision, and CAD/CAM.",
    "credit_hours": 3
  },
  {
    "course_id": "c-114",
    "alpha_code": "ITCS",
    "numeric_code": "4152",
    "title": "Introduction to Computer Vision",
    "description": "Computer Vision is the study of enabling machines to \"see\" the visual world (i.e., understand images and videos). In this course, the students will learn fundamental computer vision algorithms and have opportunities to implement them. Further, we will be discussing more recent state-of-the-art visual representation learning approaches.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4158",
    "alpha_code": "ITCS",
    "numeric_code": "4158",
    "title": "Blockchain System Architecture",
    "description": "Introduces students to Blockchain technology, which can be used to record and transfer digital assets, and the trustless system architecture underlying this technology. Employs a hands-on learning approach, using open-source platforms such as Hyperledger or Ethereum.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4161",
    "alpha_code": "ITCS",
    "numeric_code": "4161",
    "title": "Intellectual Property Aspects of Computing",
    "description": "This course explores the broad field of intellectual property and the many aspects related to computing. Topics covered include software copyrights, software patents, trademarks and service marks, employment contracts, non-compete agreements, software licenses, software development contracts, preservation of digital evidence, protection of trade secrets, cyberspace law and the use of mediation in IP disputes.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4165",
    "alpha_code": "ITCS",
    "numeric_code": "4165",
    "title": "Computing Entrepreneurship",
    "description": "Introduction to entrepreneurship and the specificities of creating a computing and technology driven small business. An overview of how successful entrepreneurs learn about the marketplace, conduct financial analyses, and utilize management skills to develop entrepreneurial opportunities. Other topics include: intellectual property protection, funding options, technology business planning, and start-up structure.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4180",
    "alpha_code": "ITCS",
    "numeric_code": "4180",
    "title": "Mobile Application Development",
    "description": "Mobile platforms are at the center of attention of users and organizations nowadays. Most organizations and businesses are rapidly migrating toward the cloud and need to provide a fast and easy mechanism for users to stay connected to their services. Mobile applications are the top trend nowadays given the high variety of new mobile devices and platforms such as Apple's iOS and Google's Android. In this course, students are introduced to the foundations of mobile development and its unique requirements and constraints. Students design and build a variety of mobile applications with a hands-on and project-based approach.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4182",
    "alpha_code": "ITCS",
    "numeric_code": "4182",
    "title": "Introduction to High-Performance Computing",
    "description": "Fundamentals of parallel computer systems; throughput computing; memory hierarchies; computation/communication overlapping; mapping high level programs to low level components; leveraging accelerators; performance optimization; performance evaluation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4230",
    "alpha_code": "ITCS",
    "numeric_code": "4230",
    "title": "Intro to Game Design & Dvlpmnt",
    "description": "Basic concepts and techniques for electronic game design and development. Topics include: game history and genres, game design teams and processes, what makes a game fun, level and model design, game scripting and programming including computer graphics and animation, artificial intelligence, industry issues, and gender and games.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4231",
    "alpha_code": "ITCS",
    "numeric_code": "4231",
    "title": "Adv Game Design & Develpmnt",
    "description": "Advanced concepts and techniques for electronic game design and development. A project-centered course where students explore complex gameplay and interactivity. Explores topics from the introductory course in more depth, such as: applying software engineering techniques to developing games, advanced game programming and scripting, networking, graphics, physics, audio, game data structures and algorithms, and artificial intelligence.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4232",
    "alpha_code": "ITCS",
    "numeric_code": "4232",
    "title": "Game Design & Dvlpmnt Studio",
    "description": "Application of advanced concepts and techniques for electronic game design and development. Teams use engineering techniques to incorporate game programming and scripting, networking, graphics, physics, audio, game data structures and algorithms, and artificial intelligence into an electronic game. Individuals develop a complete portfolio of prior work and the course project.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4235",
    "alpha_code": "ITCS",
    "numeric_code": "4235",
    "title": "Game Engine Construction",
    "description": "Introduction to principles and techniques behind modern computer and console game engines. Graphics Rendering Pipeline (transformations, lighting, shading); 2D/3D Texture Mapping; Image Based Rendering; Spatial Structures and Acceleration Algorithms; Level of Detail; Collision Detection, Culling and Intersection Methods; Vertex/Pixel Shaders; Pipeline Optimization; Rendering Hardware.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-4236",
    "alpha_code": "ITCS",
    "numeric_code": "4236",
    "title": "Artificial Intell Comp Games",
    "description": "Application of advanced concepts and techniques in artificial intelligence for electronic game design and development. An investigation of the artificial intelligence techniques necessary for an agent to act, or appear to act, intelligently in interactive virtual worlds. Topics include: uncertainty reasoning, machine learning, perception, knowledge representation, search, and planning. Emphasis is on implementation and experimentation with the goal of building robust intelligent agents in interactive entertainment domains. Elements of multi-agent collaboration and the use of cognitive architectures in interactive computer games are also discussed.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5010",
    "alpha_code": "ITCS",
    "numeric_code": "5010",
    "title": "Topics in Computer Science",
    "description": "Topics in computer science selected to supplement the regular course offerings. A student may register for multiple sections of the course with different topics in the same semester or in different semesters.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5102",
    "alpha_code": "ITCS",
    "numeric_code": "5102",
    "title": "Survey of Programming Languages",
    "description": "Study of the concepts underlying various computer languages, and comparing and evaluating various language features. History and development of various languages, such as FORTRAN, ALGOL, PASCAL, MODULA-2, C, C++, Ada, Lisp, Smalltalk, Prolog.; evaluation and comparison of various algorithms and language suitability. Selection of languages for problems/environments. Overview of various languages.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5120",
    "alpha_code": "ITCS",
    "numeric_code": "5120",
    "title": "ITCS 5120",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5121",
    "alpha_code": "ITCS",
    "numeric_code": "5121",
    "title": "Information Visualization",
    "description": "Information visualization concepts, theories, design principles, popular techniques, evaluation methods, and information visualization applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5122",
    "alpha_code": "ITCS",
    "numeric_code": "5122",
    "title": "Visual Analytics",
    "description": "Introduces the new field of visual analytics, which integrates interactive analytical methods and visualization. Topics include: critical thinking, visual reasoning, perception/cognition, statistical and other analysis techniques, principles of interaction, and applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5123",
    "alpha_code": "ITCS",
    "numeric_code": "5123",
    "title": "Visualization & Visual Commun",
    "description": "Understanding the relatively technical field of visualization from the point of view of visual communication, this course draws connections with photography, design, illustration, aesthetics, and art. Both technical and theoretical aspects of the various fields are covered, and the connections between them are investigated.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5141",
    "alpha_code": "ITCS",
    "numeric_code": "5141",
    "title": "Computer Organization and Architecture",
    "description": "Explores the design, organization, and performance characteristics of modern computer systems, focusing on processing units, memory systems, and interconnects. Students will study the architectures and microarchitectures of the Central Processing Unit (CPU), Graphic Processing Unit (GPU), and Tensor Processing Unit (TPU), hardware and software threading and synchronization in CPU and GPU, memory and caching mechanisms; principles of locality of software programs; virtual memory and address translation; and system interconnects linking processors, memory, storage, and accelerators. The course also covers discrete memory systems and the role of accelerator architectures in offloading computation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5150",
    "alpha_code": "ITCS",
    "numeric_code": "5150",
    "title": "Mobile Robotics",
    "description": "An introduction to basic concepts and techniques used in mobile robotics. Topics include: mobile robot hardware, sensors and sensor data processing, planning and control, robot architectures, localization and mapping, path planning, and mobile robot applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5153",
    "alpha_code": "ITCS",
    "numeric_code": "5153",
    "title": "Applied Artificial Intelligence",
    "description": "Introduction to fundamental concepts of Artificial Intelligence (AI), while focusing on the practical application of AI algorithms and technologies to the solution of real-world problems. Students work with state-of-the-art libraries and frameworks, such as OpenAI, TensorFlow, PyTorch, Azure AI, and OpenCV. Topics include: pathfinding, adversarial search, deep reinforcement learning, using neural networks to solve classification problems, speech recognition, language translation, object identification, and image manipulation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5154",
    "alpha_code": "ITCS",
    "numeric_code": "5154",
    "title": "Applied Machine Learning",
    "description": "Explores the components of machine learning prediction functions for classification and regression with an emphasis on practical applications. Topics include: fundamental concepts, such as training, validation, overfitting, and error rates. Also introduces commonly-used machine learning algorithms, such as decision trees, naive Bayes, neural networks and random forests. Covers the complete machine learning pipeline, including data collection, feature creation, algorithms, and evaluation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5156",
    "alpha_code": "ITCS",
    "numeric_code": "5156",
    "title": "ITCS 5156",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5161",
    "alpha_code": "ITCS",
    "numeric_code": "5161",
    "title": "Intellectual Propery Aspects of Computing",
    "description": "Explores the broad field of intellectual property and the many aspects related to computing. Topics include: software copyrights, software patents, trademarks and service marks, employment contracts, non-compete agreements, software licenses, software development contracts, preservation of digital evidence, protection of trade secrets, cyberspace law and the use of mediation in IP disputes.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5180",
    "alpha_code": "ITCS",
    "numeric_code": "5180",
    "title": "Mobile Application Development",
    "description": "Mobile platforms are at the center of attention of users and organizations nowadays. Most organizations and businesses are rapidly migrating toward the cloud and need to provide a fast and easy mechanism for users to stay connected to their services. Mobile applications are the top trend nowadays given the high variety of new mobile devices and platforms such as Apple's iOS and Google's Android. In this course, students are introduced to the foundations of mobile development and its unique requirements and constraints. Students design and build a variety of mobile applications with a hands-on and projectbased approach.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5182",
    "alpha_code": "ITCS",
    "numeric_code": "5182",
    "title": "Introduction to High Performance Computing",
    "description": "Fundamentals of parallel computer systems; throughput computing; memory hierarchies; computation/communication overlapping; mapping high level programs to low level components; leveraging accelerators; performance optimization; performance evaluation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5230",
    "alpha_code": "ITCS",
    "numeric_code": "5230",
    "title": "Intro to Game Design & Dvlpmnt",
    "description": "Basic concepts and techniques for electronic game design and development. Topics include: game history and genres, game design teams and processes, what makes a game fun, level and model design, game scripting and programming including computer graphics and animation, artificial intelligence, industry issues, and gender and games.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5231",
    "alpha_code": "ITCS",
    "numeric_code": "5231",
    "title": "Adv Game Design & Development",
    "description": "Advanced concepts and techniques for electronic game design and development. A project-centered course where students explore complex gameplay and interactivity. Explores topics from the introductory course in more depth, such as: applying software engineering techniques to developing games, advanced game programming and scripting, networking, graphics, physics, audio, game data structures and algorithms, and artificial intelligence.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5232",
    "alpha_code": "ITCS",
    "numeric_code": "5232",
    "title": "Game Design & Dvlpmnt Studio",
    "description": "Application of advanced concepts and techniques for electronic game design and development. Teams will use engineering techniques to incorporate game programming and scripting, networking, graphics, physics, audio, game data structures and algorithms, and artificial intelligence into an electronic game. Individuals will develop a complete portfolio of prior work and the course project.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5235",
    "alpha_code": "ITCS",
    "numeric_code": "5235",
    "title": "Game Engine Construction",
    "description": "Introduction to principles and techniques behind modern computer and console game engines. Graphics Rendering Pipeline (transformations, lighting ,shading); 2D/3D Texture Mapping; Image Based Rendering; Spatial Data Structures and Acceleration Algorithms; Level of Detail; Collision Detection, Culling and Intersection Methods; Vertex/Pixel Shaders; Pipeline Optimization; Rendering Hardware.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5236",
    "alpha_code": "ITCS",
    "numeric_code": "5236",
    "title": "Artificial Intell Comp Games",
    "description": "Application of advanced concepts and techniques in artificial intelligence for electronic game design and development. An investigation of the artificial intelligence techniques necessary for an agent to act, or appear to act, intelligently in interactive virtual worlds. Topics include: uncertainty reasoning, machine learning, perception, knowledge representation, search, and planning. Emphasis will be on implementation and experimentation with the goal of building robust intelligent agents in interactive entertainment domains. Elements of multi-agent collaboration and the use of cognitive architectures in interactive computer games will also be discussed.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-5356",
    "alpha_code": "ITCS",
    "numeric_code": "5356",
    "title": "Machine Learning Models",
    "description": "Machine learning has been successfully applied to many different areas such as autonomous control of cars and robots, natural language processing, image recognition, health science, biology, and data mining. This course introduces fundamental concepts and methods to learn from data for computational data analysis, including pattern recognition, prediction, and visualization. For this, this course covers supervised learning, unsupervised learning, and reinforcement learning, including linear regression, perceptron, k-Nearest Neighbor, logistic regression, clustering, dimensionality reduction, reinforcement learning, and neural networks based on the foundations of linear algebra, probability theory, and optimization.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6010",
    "alpha_code": "ITCS",
    "numeric_code": "6010",
    "title": "Topics in Computer Science",
    "description": "Topics in computer science selected to supplement the regular course offerings. Students may register for multiple sections of the course with different topics in the same semester or in different semesters.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6040",
    "alpha_code": "ITCS",
    "numeric_code": "6040",
    "title": "Topics in Data Science",
    "description": "Topics in data science selected to supplement the regular course offerings. Students may register for multiple sections of the course with different topics in the same semester or in different semesters.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6050",
    "alpha_code": "ITCS",
    "numeric_code": "6050",
    "title": "Topics in Artificial Intelligence",
    "description": "Topics in Artificial Intelligence selected to supplement the regular course offerings.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6100",
    "alpha_code": "ITCS",
    "numeric_code": "6100",
    "title": "Big Data Anlytcs for Comp Avdt",
    "description": "An introduction to the use of big data as a strategic resource. A focus is placed on integrating the knowledge of analytics tools with an understanding of how companies leverage data analytics to gain strategic advantage. A case approach is used to emphasize hands-on learning and a real-world view of big data analytics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6101",
    "alpha_code": "ITCS",
    "numeric_code": "6101",
    "title": "Natural Language Processing",
    "description": "Natural Language Processing (NLP) is a branch of Artificial Intelligence (AI) concerned with developing computer systems that can process, understand, or communicate in natural language. The course will cover foundational techniques for developing state-of-the-art NLP models, such as Large Language Models (LLMs), as well as techniques for understanding their behavior and limitations. In parallel, the course will introduce advanced approaches for a wide range of NLP applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6102",
    "alpha_code": "ITCS",
    "numeric_code": "6102",
    "title": "Deep Reinforcement Learning",
    "description": "Like humans and animals, AI interacts with its environment by making decisions and taking actions. These interactions shape the environment and generate new observations, which must be incorporated into future decisions. Reinforcement learning provides machine learning techniques for behavior learning through these dynamic interactions. This course emphasizes practical deep reinforcement learning (DRL) algorithms, using deep neural networks to learn behaviors from high-dimensional data.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6112",
    "alpha_code": "ITCS",
    "numeric_code": "6112",
    "title": "Software Syst Design & Impl",
    "description": "Introduction to the techniques involved in the planning and implementation of large software systems. Emphasis on human interface aspects of systems. Planning software projects; software design process; top-down design; modular and structured design; management of software projects; testing of software; software documentation; choosing a language for a software system.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6114",
    "alpha_code": "ITCS",
    "numeric_code": "6114",
    "title": "Algorithm & Data Structures",
    "description": "Analyzing algorithms and problems; data abstraction and data structures; recursion and induction; time and space complexities; searching and sorting; search trees and tries; hashing; heaps; dynamic programming; graph algorithms; string matching; NP-complete problems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6115",
    "alpha_code": "ITCS",
    "numeric_code": "6115",
    "title": "Advanced Algorithms",
    "description": "Randomized Algorithms; Parallel/Distributed algorithms; Approximation Algorithms; Combinatorial Optimization and Graph Algorithms; Algorithms in Non-Classical Models.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6116",
    "alpha_code": "ITCS",
    "numeric_code": "6116",
    "title": "Optimization for Machine Learning",
    "description": "Optimization formulations and algorithms play a central role in modern data science, machine learning and artificial intelligence. This graduate course provides an introduction to the basics of continuous optimization, with an emphasis on scalable techniques used in data science and machine learning applications. Students study basic complexity properties of relevant optimization algorithms and their relationship with topics in machine learning such as (generalized) principal component analysis, sparse and logistic regression, regularized empirical risk minimization and the training of deep neural networks. The course also focuses on practical implementations of these algorithms and the usage of optimization modeling software which leverages state-of-the-art optimization solvers.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6120",
    "alpha_code": "ITCS",
    "numeric_code": "6120",
    "title": "Computer Graphics",
    "description": "Introduction to the design and implementation of interactive graphics systems. Raster and vector display systems, I/O devices; graphics primitives and their attributes; raster algorithms and clipping; 2D/3D geometric transformations; 3D viewing and projections; hierarchical and procedural models; surface representation; color and lighting models; rendering algorithms; global illumination and texture mapping.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6121",
    "alpha_code": "ITCS",
    "numeric_code": "6121",
    "title": "Data and Information Visualization",
    "description": "Topics in scientific and information visualization, including data and visualization foundations; human vision and cognition; categorical, quantitative and time varying data; spatial visualization; graph/tree visualization; visualization evaluation and design; visualization case studies.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6124",
    "alpha_code": "ITCS",
    "numeric_code": "6124",
    "title": "Illustrative Visualization",
    "description": "The state-of-the-art of illustrative visualization techniques, which transform large-scale, complex datasets to succinct, nonphotorealistic visualization styles and at the same time preserve important data features. Topics include: 2D/3D stippling, interactive line drawings, animated visualization, non-photorealisitc rendering, design, and evaluation of illustrative visualization approaches.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6125",
    "alpha_code": "ITCS",
    "numeric_code": "6125",
    "title": "Virtual & Augmented Reality",
    "description": "The design and implementation of Virtual and Augmented Reality systems and applications. Topics include: position tracking, design of head-tracked and head-mounted displays, stereoscopic display, 3D user interface design, presence measurement, and applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6132",
    "alpha_code": "ITCS",
    "numeric_code": "6132",
    "title": "Model & Analy of Comm Netwrks",
    "description": "The objective is to develop an understanding of modeling and analysis techniques for communication systems and networks. Enable the student to understand how to comparatively analyze the cost and performance impact of network architecture and protocol design decisions. Modeling techniques for analytical analysis, simulation based analysis, and measurement based analysis will be presented. Topics include: validation/verification of models, workload characterization, metric selection, presentation and interpretation of results. A semester long analysis project will be undertaken.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6134",
    "alpha_code": "ITCS",
    "numeric_code": "6134",
    "title": "Digital Image Processing",
    "description": "Image perception; image types/applications; image restoration and enhancement; edge/boundary detection; image transformation; image segmentation; statistical and syntactical pattern recognition; image information measures and compression.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6141",
    "alpha_code": "ITCS",
    "numeric_code": "6141",
    "title": "Computer System and Architecture: Performance and Implementation",
    "description": "Examines the performance aspects of advanced computer systems and parallel architecture, design choices of computer system and architecture implementation, and use of quantitative performance models to evaluate each choice. The course includes a project for developing or evaluating a selected computer system architecture. Topics include: parallel computer architecture of Central Processing Unit (CPU) and Graphic Processing Unit (GPU); domain specific architectures; CPU/GPU memory hierarchy and caching architecture; coherence of memory systems; discrete memory system and offloading computation of accelerator architecture; performance models and metrics for computation; techniques and tools for performance analysis and optimization.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6144",
    "alpha_code": "ITCS",
    "numeric_code": "6144",
    "title": "Operating Systems Design",
    "description": "Introduction to features of a large-scale operating system with emphasis on resource-sharing environments. Computer system organization; resource management; multiprogramming; multiprocessing; file systems; virtual machine concepts; protection and efficiency.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6145",
    "alpha_code": "ITCS",
    "numeric_code": "6145",
    "title": "Parallel Computing",
    "description": "Introduction to a wide range of applications, including database systems, web browsers, video games and Artificial Intelligence systems to analyze and improve the performance of applications and analyze parallel codes and systems to predict their performance and bottlenecks. Topics include: Programming multi-core systems and GPUs, theoretical models of parallel computing, performance analysis, parallel algorithms, and real-world applications of parallel computing.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6150",
    "alpha_code": "ITCS",
    "numeric_code": "6150",
    "title": "Foundations of Artificial Intelligence",
    "description": "Examines the basic design principles, concepts and algorithms that can be used to design artificially intelligent systems. Topics include: Agent models, search algorithms; game playing; constraint satisfaction problems; Markov decision processes & reinforcement learning; supervised learning; knowledge representation; logic; Bayesian & decision networks; sampling; advanced topics as time permits. Students are expected to have familiarity with high-level, general-purpose programming language such as Python; Fundamental concepts from probability theory; Basic data structures and algorithms such as queues, trees, graphs, hash tables, and sorting.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6151",
    "alpha_code": "ITCS",
    "numeric_code": "6151",
    "title": "Intelligent Robotics",
    "description": "General introduction to spatial descriptions and transformations, and manipulator position and motion. More study on robot planning, programming, sensing, vision, and CAD/CAM.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6152",
    "alpha_code": "ITCS",
    "numeric_code": "6152",
    "title": "Robot Motion Planning",
    "description": "Introduction to algorithmic techniques for robot motion planning. Topics include: configuration space representations, roadmap methods, cell decomposition methods, potential field techniques, randomized path planning, collision detection, nonholonomic motion planning, multiple robot coordination, and manipulation planning. These techniques are motivated by applications of motion planning to mobile robots and robot manipulators, assembly planning, computer aided design, computer graphics, and bioinformatics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6155",
    "alpha_code": "ITCS",
    "numeric_code": "6155",
    "title": "Knowledge-Based Systems",
    "description": "Knowledge systems; knowledge discovery; association rules; action rules, hierarchical classifiers, cascade classifiers, query languages and their semantics; cooperative and collaborative systems; ontology and metadata; flexible query answering; chase algorithms and data sanitization methods; decision support systems in medicine; and automatic indexing of music.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6156",
    "alpha_code": "ITCS",
    "numeric_code": "6156",
    "title": "Machine Learning",
    "description": "Introduction of advanced concepts, techniques, and algorithms underlying the theory and practice of machine learning (ML) and deep learning. The description of the formal properties of the algorithms will be supplemented with motivating applications in areas such as natural language processing, computer vision, education, or medicine. Topics include: bias-variance trade-off; ensemble methods; autoencoders, convolutional neural networks, (gated) recurrent neural networks and attention; Transformer and language models; probabilistic graphical models and structured outputs; energy-based models, GANs, VAEs, and diffusion; time series forecasting; explainability and probing of ML models; bias in ML models; theoretical underpinnings of deep learning; deep reinforcement learning (RL).",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6157",
    "alpha_code": "ITCS",
    "numeric_code": "6157",
    "title": "Visual Databases",
    "description": "Topics include: representation of visual content, querying visual databases, content-based interactive browsing and navigation, system architecture, similarity models, indexing visual databases, data models and knowledge structures, image retrieval by similarity, and video retrieval by content.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6160",
    "alpha_code": "ITCS",
    "numeric_code": "6160",
    "title": "Database Systems",
    "description": "The modeling, programming, and implementation of database systems. Focuses on relational database systems, but may also address non-relational databases or other advanced topics. Topics include: (1) modeling: conceptual data modeling, ER diagram, relational data model, schema design and refinement; (2) programming: relational algebra and calculus, SQL, constraints, triggers, views; (3) implementation: data storage, indexing, query execution, query optimization, and transaction management; and (4) advanced: semi-structured data model, XML, and other emerging topics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6162",
    "alpha_code": "ITCS",
    "numeric_code": "6162",
    "title": "Data Mining",
    "description": "Exploration of knowledge discovery and data mining algorithms for data analysis, with an emphasis on techniques suitable for large datasets. Topics include: Data Operations (fusion, reduction, sanitization, balancing), Association/Representative Rules, Clustering, High Dimensional & Distributed Data Mining, Dimensionality Reduction, Link Analysis, and Actionability (Action and Meta-Action Rules). The curriculum also spans a diverse range of data mining areas such as Mining Data Streams, Web Mining, Web Advertising, Knowledge-Based Recommendation Systems, and Personalization. Throughout the course, a special focus will be placed on practical applications, showcasing diverse examples from fields like healthcare and business.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6163",
    "alpha_code": "ITCS",
    "numeric_code": "6163",
    "title": "Data Warehousing",
    "description": "Topics include: use of data in discovery of knowledge and decision making; the limitations of relational databases and SQL queries; the warehouse data models: multidimensional, star, snowflake; architecture of a data warehouse and the process of warehouse construction; data consolidation from various sources; optimization; techniques for data transformation and knowledge extraction; relations with enterprise modeling.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6165",
    "alpha_code": "ITCS",
    "numeric_code": "6165",
    "title": "Coding & Info Theory",
    "description": "Information theory; coding theory; Shannon's theorem; Markov process; channel capacity; data transmission codes; error correcting codes; data compression; data encryption.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6166",
    "alpha_code": "ITCS",
    "numeric_code": "6166",
    "title": "Computer Comm & Networks",
    "description": "Introduction to the fundamental principles and cutting-edge technologies that underpin computer networks, including OSI layered architectures, application layer protocols, flow and congestion control protocols, routing protocols, MAC layer protocols, software-defined networking (SDN), AI-infused protocols, and the emerging applications of computer networks in the smart future, such as AI-as-a-Service, smart cities, transportation, retail, healthcare, and manufacturing. Topics Include: Basics of Internet, Layer Protocols, Next-generation Wireless Networking, Software-defined Networking, and AI-enabled/AI-native Networking.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6167",
    "alpha_code": "ITCS",
    "numeric_code": "6167",
    "title": "Advanced Networking Protocols",
    "description": "Advanced networking concepts and protocols related to the design, implementation, integration, and management of networking and communication systems. Topics include: topology control protocols, ad hoc routing protocols, power management protocols, distributed data processing protocols for various networking systems (Internet, wireless mesh networks, ad hoc networks, sensor networks, peer-to-peer networks).",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6168",
    "alpha_code": "ITCS",
    "numeric_code": "6168",
    "title": "Wireless Comm & Networks",
    "description": "An overview of mobile systems and wireless networking technologies. Emphasis on resource management, routing and quality of service at the MAC and networking layers for mobile systems. Students undertake a semester long research project to survey the research literature and identify specific challenges for cellular telecommunications, wireless LANS, ad hoc networks, mesh networks or sensor networks.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6169",
    "alpha_code": "ITCS",
    "numeric_code": "6169",
    "title": "Computer Vision",
    "description": "Computer Vision involves teaching machines to interpret and understand the visual world, namely images and videos. In this course, students will learn advanced computer vision algorithms applied in real-world scenarios. As a project-based curriculum, it offers hands-on experience by enabling students to implement industry-relevant computer vision algorithms. Additionally, the course will explore state-of-the-art approaches including CNNs, Vision Transformers, Diffusion Models, and self-supervised learning.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6177",
    "alpha_code": "ITCS",
    "numeric_code": "6177",
    "title": "ITCS 6177",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6190",
    "alpha_code": "ITCS",
    "numeric_code": "6190",
    "title": "Cloud Computing for Data Analysis",
    "description": "Introduction to the basic principles of cloud computing for dataintensive applications. Focuses on parallel computing using Google's MapReduce paradigm on Linux clusters, and algorithms for large-scale data analysis applications in web search, information retrieval, computational advertising, and business and scientific data analysis. Students read and present research papers on these topics, and implement programming projects using Hadoop, an open source implementation of Google's MapReduce technology, and related NoSQL technologies for analyzing unstructured data.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6216",
    "alpha_code": "ITCS",
    "numeric_code": "6216",
    "title": "Intro to Cognitive Science",
    "description": "Multiple perspectives on the study of intelligent systems. Broad coverage of such topics as philosophy of mind; human memory processes; reasoning and problem solving; artificial intelligence; language processing (human and machine); neural structures and processes; and vision. Also included is participation in the cognitive science seminar.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6265",
    "alpha_code": "ITCS",
    "numeric_code": "6265",
    "title": "Advanced Topics in Data Mining",
    "description": "Continuation and extension of ITCS 6162. Information visualization in data mining and knowledge discovery, predictive data mining, mining of multimedia sources, mining of unstructured data, distributed data mining, mining of Web data/information, mining complex types of data, mining of biotechnology data, applications, and trends in data mining.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6322",
    "alpha_code": "ITCS",
    "numeric_code": "6322",
    "title": "Complex Adaptive Systems",
    "description": "Complex adaptive systems (CAS) are networked (agents/part interact with their neighbors and, occasionally, distant agents), nonlinear (the whole is greater than the sum of its parts), adaptive (the system learns to change with its environment), open (new resources are being introduced into the environment), dynamic (the change is a norm), emergent (new, unplanned features of the system get introduced through the interaction of its parts/agents), and selforganizing (the parts organize themselves into a hierarchy of subsystems of various complexity). Ant colonies, networks of neurons, the immune system, the Internet, social institutions, organization of cities, and the global economy are a few examples where the behavior of the whole is much more complex than the behavior of the parts. Examples of current research efforts are provided. Topics include: Selforganization; emergent properties; learning; agents; localization affect; adaptive systems; nonlinear behavior; chaos; complexity.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6345",
    "alpha_code": "ITCS",
    "numeric_code": "6345",
    "title": "Modern Data Science Systems",
    "description": "Advanced and recent techniques in data science, and their applications to business problems. Topics include: enterprise search and question answering, machine learning with neural networks, probabilistic and graph algorithms, and topological data analysis. Most assignments are done \"in the cloud.\" The course assumes basic knowledge of data science exemplified by a graduate, undergraduate, or online machine learning course; a natural language processing course; as well as knowledge of elementary linear algebra, calculus, and statistics. Some experience with cloud computing is also expected.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6490",
    "alpha_code": "ITCS",
    "numeric_code": "6490",
    "title": "Industrial Internship",
    "description": "Full- or part-time academic year internship in computer science areas complementary to the concentration area of studies and designed to allow theoretical and course-based practical learning to be applied in a supervised industrial experience. Each student's internship program must be approved by the graduate program director. A mid-term report and a final report to be evaluated by the graduate program director are required. Grading is on a Pass/Unsatisfactory basis by the graduate program director in consultation with off-campus supervisor at the internship organization. The credit hours may only count towards the elective requirement.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6617",
    "alpha_code": "ITCS",
    "numeric_code": "6617",
    "title": "Computational Human Behavior Modeling",
    "description": "Computational human behavior modeling is a research area at the intersection of computer science and social science, including psychology, sociology, communication, and linguistics. Its objective is to advance both fields by combining the power of data analytics and artificial intelligence with the scientific method for studying human data and human behavior. This course is a research seminar in which students engage with research through a series of readings, understanding concepts in the social sciences about human language, attitudes, and behaviors and understand how these concepts can be formalized into computational models or algorithms.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-6880",
    "alpha_code": "ITCS",
    "numeric_code": "6880",
    "title": "Individual Study",
    "description": "With the direction of a faculty member, students plan and implement appropriate objectives and learning activities to develop specific areas of expertise through research, reading, and individual projects.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itcs-6881",
    "alpha_code": "ITCS",
    "numeric_code": "6881",
    "title": "Individual Study in AI, Robotics, and Gaming",
    "description": "With the direction of a faculty member, students plan and implement appropriate objectives and learning activities to develop specific areas of expertise through research, reading, and individual projects in AI, Robotics, and Gaming.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itcs-6882",
    "alpha_code": "ITCS",
    "numeric_code": "6882",
    "title": "Individual Study in Data Science",
    "description": "With the direction of a faculty member, students plan and implement appropriate objectives and learning activities to develop specific areas of expertise through research, reading, and individual projects in Data Science.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itcs-6883",
    "alpha_code": "ITCS",
    "numeric_code": "6883",
    "title": "Individual Study in Software, Systems, and Networks",
    "description": "With the direction of a faculty member, students plan and implement appropriate objectives and learning activities to develop specific areas of expertise through research, reading, and individual projects in Software, Systems, and Networks.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itcs-6991",
    "alpha_code": "ITCS",
    "numeric_code": "6991",
    "title": "Computer Science Thesis",
    "description": "Graduate thesis research. Detailed exploration of an area of computer science chosen for thesis research.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itcs-8010",
    "alpha_code": "ITCS",
    "numeric_code": "8010",
    "title": "Topics in Computer Science",
    "description": "Topics in computer science selected to supplement the regular course offerings. A student may register for multiple sections of the course with different topics in the same semester or in different semesters.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8050",
    "alpha_code": "ITCS",
    "numeric_code": "8050",
    "title": "Topics in Artificial Intelligence",
    "description": "Topics in Artificial Intelligence selected to supplement the regular course offerings.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8101",
    "alpha_code": "ITCS",
    "numeric_code": "8101",
    "title": "Natural Language Processing",
    "description": "Natural Language Processing (NLP) is a branch of Artificial Intelligence (AI) concerned with developing computer systems that can process, understand, or communicate in natural language. The course will cover foundational techniques for developing state-of-the-art NLP models, such as Large Language Models (LLMs), as well as techniques for understanding their behavior and limitations. In parallel, the course will introduce advanced approaches for a wide range of NLP applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8102",
    "alpha_code": "ITCS",
    "numeric_code": "8102",
    "title": "Deep Reinforcement Learning",
    "description": "Like humans and animals, AI interacts with its environment by making decisions and taking actions. These interactions shape the environment and generate new observations, which must be incorporated into future decisions. Reinforcement learning provides machine learning techniques for behavior learning through these dynamic interactions. This course emphasizes practical deep reinforcement learning (DRL) algorithms, using deep neural networks to learn behaviors from high-dimensional data.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8112",
    "alpha_code": "ITCS",
    "numeric_code": "8112",
    "title": "Software Syst Des & Impl",
    "description": "Introduction to the techniques involved in the planning and implementation of large software systems. Emphasis on human interface aspects of systems. Planning software projects; software design process; top-down design; modular and structured design; management of software projects; testing of software; software documentation; choosing a language for software system.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8114",
    "alpha_code": "ITCS",
    "numeric_code": "8114",
    "title": "Algorithms & Data Structures",
    "description": "Analyzing algorithms and problems; data abstraction and data structures; recursion and induction; time and space complexities; searching and sorting; search trees and tries; hashing; heaps; dynamic programming; graph algorithms; string matching; NP-complete problems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8115",
    "alpha_code": "ITCS",
    "numeric_code": "8115",
    "title": "Advanced Algorithms",
    "description": "Topics include: Randomized Algorithms; Parallel/Distributed Algorithms; Approximation Algorithms; Combinatorial Optimization and Graph Algorithms; and Algorithms in Non-Classical Models.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8116",
    "alpha_code": "ITCS",
    "numeric_code": "8116",
    "title": "Optimization for Machine Learning",
    "description": "Optimization formulations and algorithms play a central role in modern data science, machine learning and artificial intelligence. This graduate course provides an introduction to the basics of continuous optimization, with an emphasis on scalable techniques used in data science and machine learning applications. Students study basic complexity properties of relevant optimization algorithms and their relationship with topics in machine learning such as (generalized) principal component analysis, sparse and logistic regression, regularized empirical risk minimization and the training of deep neural networks. The course also focuses on practical implementations of these algorithms and the usage of optimization modeling software which leverages state-of-the-art optimization solvers.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8120",
    "alpha_code": "ITCS",
    "numeric_code": "8120",
    "title": "Computer Graphics",
    "description": "Introduction to the design and implementation of interactive graphics systems. Raster and vector display systems, I/O devices; graphics primitives and their attributes; raster algorithms and clipping; 2D/3D geometric transformations; 3D viewing and projections; hierarchical and procedural models; surface representation; color and lighting models; rendering algorithms; global illumination and texture mapping.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8121",
    "alpha_code": "ITCS",
    "numeric_code": "8121",
    "title": "Data and Information Visualization",
    "description": "Topics in scientific and information visualization, including data and visualization foundations; human vision and cognition; categorical, quantitative and time varying data; spatial visualization; graph/tree visualization; visualization evaluation and design; visualization case studies.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8124",
    "alpha_code": "ITCS",
    "numeric_code": "8124",
    "title": "Illustrative Visualization",
    "description": "The state-of-the-art of illustrative visualization techniques, which transform large-scale, complex datasets to succinct, nonphotorealistic visualization styles and at the same time preserve important data features. Topics include: 2D/3D stippling, interactive line drawings, animated visualization, non-photorealisitc rendering, design, and evaluation of illustrative visualization approaches.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8125",
    "alpha_code": "ITCS",
    "numeric_code": "8125",
    "title": "Virtual & Augmented Reality",
    "description": "The design and implementation of Virtual and Augmented Reality systems and applications. Topics include: position tracking, design of head-tracked and head-mounted displays, stereoscopic display, 3D user interface design, presence measurement, and applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8132",
    "alpha_code": "ITCS",
    "numeric_code": "8132",
    "title": "Model & Analy of Comm Networks",
    "description": "Students develop an understanding of modeling and analysis techniques for communication systems and networks. Comparatively analyze the cost and performance impact of network architecture and protocol design decisions. Modeling techniques for analytical analysis, simulation-based analysis, and measurement-based analysis. Topics include: validation/verification of models, workload characterization, metric selection, presentation and interpretation of results. A semester long analysis project is undertaken.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8134",
    "alpha_code": "ITCS",
    "numeric_code": "8134",
    "title": "Digital Image Processing",
    "description": "Image perception; image types/applications; image restoration and enhancement; edge/boundary detection; image transformation; image segmentation; statistical and syntactical pattern recognition; image information measures and compression.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8141",
    "alpha_code": "ITCS",
    "numeric_code": "8141",
    "title": "Computer System and Architecture: Performance and Implementation",
    "description": "Exploration of the performance aspects of advanced computer systems and parallel architecture, design choices of computer system and architecture implementation, and use of quantitative performance models to evaluate each choice. The course includes a project for developing or evaluating a selected computer system architecture. Topics include: Parallel computer architecture of Central Processing Unit (CPU) and Graphic Processing Unit (GPU); domain specific architectures such as tensor processing unit or AI accelerators; CPU/GPU memory hierarchy and caching architecture; coherence of memory systems; discrete memory system and offloading computation of accelerator architecture; performance models and metrics for computation; techniques and tools for performance analysis and optimization.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8144",
    "alpha_code": "ITCS",
    "numeric_code": "8144",
    "title": "Operating Systems Design",
    "description": "Introduction to features of a large-scale operating system with emphasis on resource-sharing environments. Computer system organization; resource management; multiprogramming; multiprocessing; file systems; virtual machine concepts; protection and efficiency.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8145",
    "alpha_code": "ITCS",
    "numeric_code": "8145",
    "title": "Parallel Computing",
    "description": "Introduction to a wide range of applications, including database systems, web browsers, video games and Artificial Intelligence systems to analyze and improve the performance of applications and analyze parallel codes and systems to predict their performance and bottlenecks. Topics include: Programming multi-core systems and GPUs, theoretical models of parallel computing, performance analysis, parallel algorithms, and real-world applications of parallel computing. Students will learn how to analyze the performance of a parallel application; construct parallel applications to run on CPU and GPU systems; and optimize complex existing applications to derive better application runtimes.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8150",
    "alpha_code": "ITCS",
    "numeric_code": "8150",
    "title": "Foundations of Artificial Intelligence",
    "description": "Introduction to the basic design principles, concepts and algorithms that can be used to design artificially intelligent systems. Topics include: Agent models, search algorithms; game playing; constraint satisfaction problems; Markov decision processes and reinforcement learning; supervised learning; knowledge representation; logic; Bayesian and decision networks; sampling; advanced topics as time permits. Students will acquire an understanding of: translating real world problems into formalisms amenable for intelligent agent models and AI techniques; core principles and theories of artificial intelligence, basic AI techniques and algorithms, and computational limitations of AI; design systems that act intelligently and/or learn from experience; recent developments and research within the AI field; independent research in the field of AI. Students should have familiarity with high-level, general-purpose programming language such as Python; fundamental concepts from probability theory; and basic data structures and algorithms such as queues, trees, graphs, hash tables, and sorting.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8151",
    "alpha_code": "ITCS",
    "numeric_code": "8151",
    "title": "Intelligent Robotics",
    "description": "General introduction to spatial descriptions and transformations, and manipulator position and motion. More study on robot planning, programming, sensing, vision, and CAD/CAM.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8152",
    "alpha_code": "ITCS",
    "numeric_code": "8152",
    "title": "Robot Motion Planning",
    "description": "Introduction to algorithmic techniques for robot motion planning. Topics include: configuration space representations, roadmap methods, cell decomposition methods, potential field techniques, randomized path planning, collision detection, nonholonomic motion planning, multiple robot coordination, and manipulation planning. These techniques are motivated by applications of motion planning to mobile robots and robot manipulators, assembly planning, computer aided design, computer graphics, and bioinformatics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8155",
    "alpha_code": "ITCS",
    "numeric_code": "8155",
    "title": "Knowledge-Based Systems",
    "description": "Knowledge systems; knowledge discovery; association rules; action rules, hierarchical classifiers, cascade classifiers, query languages and their semantics; cooperative and collaborative systems; ontology and metadata; flexible query answering; chase algorithms and data sanitization methods; decision support systems in medicine; and automatic indexing of music.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8156",
    "alpha_code": "ITCS",
    "numeric_code": "8156",
    "title": "Machine Learning",
    "description": "Introduction to advanced concepts, techniques, and algorithms underlying the theory and practice of machine learning (ML) and deep learning. The description of the formal properties of the algorithms will be supplemented with motivating applications in areas such as natural language processing, computer vision, education, or medicine. Topics include: bias-variance trade-off; ensemble methods; autoencoders, convolutional neural networks, (gated) recurrent neural networks and attention; Transformer and language models; probabilistic graphical models and structured outputs; energy-based models, GANs, VAEs, and diffusion; time series forecasting; explainability and probing of ML models; bias in ML models; theoretical underpinnings of deep learning; deep reinforcement learning (RL).",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8157",
    "alpha_code": "ITCS",
    "numeric_code": "8157",
    "title": "Visual Databases",
    "description": "Topics include: Representation of visual content, querying visual databases, content-based interactive browsing and navigation, system architecture, similarity models, indexing visual databases, data models and knowledge structures, image retrieval by similarity, and video retrieval by content.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8160",
    "alpha_code": "ITCS",
    "numeric_code": "8160",
    "title": "Database Systems",
    "description": "The modeling, programming, and implementation of database systems. Focuses on relational database systems, but may also address non-relational databases or other advanced topics. Topics include: (1) modeling: conceptual data modeling, ER diagram, relational data model, schema design and refinement; (2) programming: relational algebra and calculus, SQL, constraints, triggers, views; (3) implementation: data storage, indexing, query execution, query optimization, and transaction management; and (4) advanced: semi-structured data model, XML, and other emerging topics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8162",
    "alpha_code": "ITCS",
    "numeric_code": "8162",
    "title": "Data Mining",
    "description": "Exploration of knowledge discovery and data mining algorithms for data analysis, with an emphasis on techniques suitable for large datasets. Topics include: Data Operations (fusion, reduction, sanitization, balancing), Association/Representative Rules, Clustering, High Dimensional & Distributed Data Mining, Dimensionality Reduction, Link Analysis, and Actionability (Action and Meta-Action Rules). The curriculum also spans a diverse range of data mining areas such as Mining Data Streams, Web Mining, Web Advertising, Knowledge-Based Recommendation Systems, and Personalization. Throughout the course, a special focus will be placed on practical applications, showcasing diverse examples from fields like healthcare and business.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8165",
    "alpha_code": "ITCS",
    "numeric_code": "8165",
    "title": "Coding & Information Theory",
    "description": "Information theory; coding theory; Shannon's theorem; Markov process; channel capacity; data transmission codes; error correcting codes; data compression; data encryption.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8166",
    "alpha_code": "ITCS",
    "numeric_code": "8166",
    "title": "Computer Comm & Networks",
    "description": "Fundamental principles and cutting-edge technologies that underpin computer networks, including OSI layered architectures, application layer protocols, flow and congestion control protocols, routing protocols, MAC layer protocols, software-defined networking (SDN), and AI-infused protocols. The course also explores emerging applications of computer networks in the smart future, such as AI-as-a-Service, smart cities, transportation, retail, healthcare, and manufacturing. Topics include: Basics of Internet, Link-layer Protocols; Network Layer Protocols, Transport Layer Protocols, Application Layer Protocols, Next-generation Wireless Networking, Software-defined Networking, AI-enabled/AI-native Networking.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8167",
    "alpha_code": "ITCS",
    "numeric_code": "8167",
    "title": "Advanced Networking Protocols",
    "description": "Focuses on advanced networking concepts and protocols related to the design, implementation, integration, and management of networking and communication systems. Topics include: topology control protocols, ad hoc routing protocols, power management protocols, distributed data processing protocols for various networking systems (Internet, wireless mesh networks, ad hoc networks, sensor networks, peer-to-peer networks).",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8168",
    "alpha_code": "ITCS",
    "numeric_code": "8168",
    "title": "Wireless Comm & Networks",
    "description": "An overview of mobile systems and wireless networking technologies. Emphasis on resource management, routing and quality of service at the MAC and networking layers for mobile systems. Students undertake a semester long research project to survey the research literature and identify specific challenges for cellular telecommunications, wireless LANS, ad hoc networks, mesh networks or sensor networks.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8169",
    "alpha_code": "ITCS",
    "numeric_code": "8169",
    "title": "Computer Vision",
    "description": "Computer Vision involves teaching machines to interpret and understand the visual world, namely images and videos. In this course, students will learn advanced computer vision algorithms applied in real-world scenarios. As a project-based curriculum, it offers hands-on experience by enabling students to implement industry-relevant computer vision algorithms. Additionally, the course will explore state-of-the-art approaches to visual representation learning.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8190",
    "alpha_code": "ITCS",
    "numeric_code": "8190",
    "title": "Cloud Computing for Data Analysis",
    "description": "Introduction to the basic principles of cloud computing for dataintensive applications. Focuses on parallel computing using Google's MapReduce paradigm on Linux clusters, and algorithms for large-scale data analysis applications in web search, information retrieval, computational advertising, and business and scientific data analysis. Students read and present research papers on these topics, and implement programming projects using Hadoop, an open source implementation of Google's MapReduce technology, and related NoSQL technologies for analyzing unstructured data.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8224",
    "alpha_code": "ITCS",
    "numeric_code": "8224",
    "title": "Biomedical Image Processing",
    "description": "Topics include: Review of image processing and pattern recognition (2-D Fourier transforms, 2-D Wavelet transform, denoising of medical images); origin and processing of X-ray images; CT images; MRI images; ultrasonic images; PET images; thermal images; electrical impedance images; cross-registration between images of different source; stereotactic neurosurgery; stereotactic radiosurgery/radiotherapy; robot-assisted surgery.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itcs-8322",
    "alpha_code": "ITCS",
    "numeric_code": "8322",
    "title": "Complex Adaptive Systems",
    "description": "Complex adaptive systems (CAS) are networked (agents/part interact with their neighbors and, occasionally, distant agents), nonlinear (the whole is greater than the sum of its parts), adaptive (the system learns to change with its environment), open (new resources are being introduced into the environment), dynamic (the change is a norm), emergent (new, unplanned features of the system get introduced through the interaction of its parts/agents), and selforganizing (the parts organize themselves into a hierarchy of subsystems of various complexity). Ant colonies, networks of neurons, the immune system, the Internet, social institutions, organization of cities, and the global economy are a few examples where the behavior of the whole is much more complex than the behavior of the parts. Covers these and similar topics in an interactive manner. Examples of our current research effort are provided. Topics include: Self-organization; emergent properties; learning; agents; localization affect; adaptive systems; nonlinear behavior; chaos; complexity.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-1212",
    "alpha_code": "ITIS",
    "numeric_code": "1212",
    "title": "ITIS 1212",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-1213",
    "alpha_code": "ITIS",
    "numeric_code": "1213",
    "title": "ITIS 1213",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-1301",
    "alpha_code": "ITIS",
    "numeric_code": "1301",
    "title": "ITIS 1301",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-2110",
    "alpha_code": "ITIS",
    "numeric_code": "2110",
    "title": "IT Infrastructure I: Design and Practice",
    "description": "This course covers basics concepts for IT infrastructure systems administration such as networking administration (e.g., DNS configuration, router configuration, firewall setup, and web server configurations), operating system administration (e.g., account and privilege management, and service management). The course grade includes the student's performance in ITIS 2110L.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-2110l",
    "alpha_code": "ITIS",
    "numeric_code": "2110L",
    "title": "IT Infrastrct I:Desn/Pract Lab",
    "description": "Guided laboratory exercises dealing with IT Infrastructure concepts and equipment. Performance in ITIS 2110L will be counted as portion of the ITIS 2110 grade.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-3105",
    "alpha_code": "ITIS",
    "numeric_code": "3105",
    "title": "Server-Side Applications and Data Management",
    "description": "This course covers principles that are important for implementing advanced Web-based applications. Emphasis is placed on industrial and business applications which require robust and secure implementations. Server-side scripting and processing techniques are exercised in course projects.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-3130",
    "alpha_code": "ITIS",
    "numeric_code": "3130",
    "title": "Introduction to Human-Centered Computing",
    "description": "Introduction to the dynamic field of Human-Centered Computing, which integrates principles of computer science, cognitive psychology, and design to create technology interfaces that prioritize user needs, experiences, and ethical considerations. Topics include: cognitive science principles to understand human information processing, user interface and user experience design techniques, ethical implications in technology, accessibility, and data visualization. Students will gain an understanding of user-centric design principles and the skills to evaluate and make ethical decisions in technology development.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-3135",
    "alpha_code": "ITIS",
    "numeric_code": "3135",
    "title": "Front-End Web Application Development",
    "description": "An introduction to front-end web application development. Students will learn the fundamentals of HTML, CSS, and JavaScript, as well as modern frameworks and libraries that simplify development, manage application state, and ensure a consistent user experience. It equips students to create interactive and responsive web applications through hands-on projects.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-3140",
    "alpha_code": "ITIS",
    "numeric_code": "3140",
    "title": "User Experience Methods",
    "description": "Focuses on the various methods used to create and enhance user experiences with technology. Incorporating elements of design thinking, this course equips students with a comprehensive toolkit to systematically identify, empathize with, and address user needs, preferences, and pain points. Students will explore an array of user-centric research methodologies, such as focus groups, user personas, and journey mapping, to gain an understanding of the target audience. They will practice heuristic evaluations, usability testing, and A/B testing to assess and refine interfaces, ensuring optimal usability and satisfaction. Through hands-on projects and case studies, students will employ design thinking processes, fostering creativity, collaboration, and iterative problem-solving to innovate and reiterate user interfaces. By the end of the course, students will have mastered a diverse range of UX methods and proficiency in selecting the most appropriate techniques for various design challenges, positioning them to excel in the dynamic and user-centered field of UX design.",
    "credit_hours": 3
  },
  {
    "course_id": "c-109",
    "alpha_code": "ITIS",
    "numeric_code": "3200",
    "title": "Intro to Info Security & Priv",
    "description": "An introductory overview of key issues and solutions for information security and privacy. Topics include: security concepts and mechanisms; security technologies; authentication mechanisms; mandatory and discretionary controls; basic cryptography and its applications; intrusion detection and prevention; information systems assurance; anonymity and privacy issues for information systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-3216",
    "alpha_code": "ITIS",
    "numeric_code": "3216",
    "title": "Introduction to Cognitive Science",
    "description": "Interdisciplinary introduction to the science of the mind. Broad coverage of such topics as philosophy of mind; human memory processes; reasoning and problem-solving; artificial intelligence; language processing (human and machine); neural structures and processes; and vision.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-3246",
    "alpha_code": "ITIS",
    "numeric_code": "3246",
    "title": "IT Infrast and SEC",
    "description": "The concepts for the design and implementation of robust IT infrastructures. Topics include: system hardening, secured access, file storage services, as well as advanced topics in design and configuration of network based services.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-3261",
    "alpha_code": "ITIS",
    "numeric_code": "3261",
    "title": "Foundations of Cloud Computing",
    "description": "Foundational elements of cloud computing. Students should be able to create simple cloud-based solutions using popular tools. Topics covered include: introduction to Internet protocols, virtual cloud networks, introduction to command line scripting, virtual servers, containers, serverless computing, cloud data storage and database options, identity and access management, content delivery networks, load balancing and cost optimization.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-3300",
    "alpha_code": "ITIS",
    "numeric_code": "3300",
    "title": "Software Requirements, Analysis and Testing",
    "description": "Explores managing, developing, and validating software requirements that lead to compliant software designs and implementations. Students will learn to elicit, analyze, specify, and verify both functional and non-functional requirements using best practices and project risk management tools. Students will gain hands-on experience in developing software requirements models, specifications, and conduct verification and validation. By the end of the course, students will be able to translate high-level system requirements into detailed software specifications, implement effective testing strategies, and ensure the final software product meets all specified requirements.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-3310",
    "alpha_code": "ITIS",
    "numeric_code": "3310",
    "title": "Software Arch & Design",
    "description": "Introduction to software design with emphasis on architectural design and design patterns. Models of software architecture. Architecture styles and patterns, including explicit, event-driven, client-server, and middleware architectures. Decomposition and composition of architectural components and interactions. Use of non-functional requirements for tradeoff analysis. Component based software development, deployment and management. A system design language, such as UML, are introduced and used throughout the course.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-3320",
    "alpha_code": "ITIS",
    "numeric_code": "3320",
    "title": "Intro Software Testing & Assur",
    "description": "Methods of evaluating software for correctness, and reliability including code inspections, program proofs and testing methodologies. Formal and informal proofs of correctness. Code inspections and their role in software verification. Unit and system testing techniques, testing tools and limitations of testing. Statistical resting, reliability models.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4010",
    "alpha_code": "ITIS",
    "numeric_code": "4010",
    "title": "Topics in Software and Information Systems",
    "description": "Topics in software and information systems selected to supplement the regular course offerings.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4164",
    "alpha_code": "ITIS",
    "numeric_code": "4164",
    "title": "AI-Assisted Software Engineering",
    "description": "Explores the integration of Artificial Intelligence (AI) with software development, covering multiple phases of the Software Development Lifecycle (SDLC), including planning, designing, coding, debugging, refactoring, testing, deployment, and management. Students will learn practical knowledge of using AI for software creation, as well as a critical mindset to evaluate, compare, critique, validate, recommend, and manage AI solutions for software development in organizations of various sizes.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4166",
    "alpha_code": "ITIS",
    "numeric_code": "4166",
    "title": "Backend Application Development",
    "description": "Delves into the core principles and advanced techniques of backend development. Through hands-on projects, students will learn API development, secure authentication methods, and deployment strategies using containerization and continuous integration/deployment pipelines.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4180",
    "alpha_code": "ITIS",
    "numeric_code": "4180",
    "title": "Mobile Application Development",
    "description": "Mobile platforms are at the center of attention of users and organizations nowadays. Most organizations and businesses are rapidly migrating toward the cloud and need to provide a fast and easy mechanism for users to stay connected to their services. Mobile applications are the top trend nowadays given the high variety of new mobile devices and platforms such as Apple's iOS and Google's Android. In this course, students are introduced to the foundations of mobile development and its unique requirements and constraints. Students design and build a variety of mobile applications with a hands-on and project-based approach.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4210",
    "alpha_code": "ITIS",
    "numeric_code": "4210",
    "title": "Introduction to Identity & Access Management",
    "description": "Explores the principles and technologies of digital identity across enterprises, government, education, healthcare, and consumer ecosystems. Students will examine authentication, authorization, role-based access, and identity governance, with attention to cloud, mobile, and regulatory challenges. Hands-on labs and case studies provide practical experience in designing IAM solutions that balance security, usability, and compliance. Graduates will understand IAM's role in cybersecurity, organizational resilience, and digital trust.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4214",
    "alpha_code": "ITIS",
    "numeric_code": "4214",
    "title": "Usable Security and Privacy",
    "description": "People are often considered the weakest link in security and privacy systems. However, this does not mean that people are at fault. Instead, systems themselves are not designed around users' conceptions and behaviors with regard to security and privacy. Thus, how people interact with current applications is critical to a system's overall security and privacy. This course provides an introduction to the usability and user interface issues related to a variety of security and privacy technologies and tools. Students will examine the security and privacy implications of users' behaviors with applications, and design guidelines for improving both the security and usability of those mechanisms. Prior courses in security and privacy or human-centered computing are a plus.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4221",
    "alpha_code": "ITIS",
    "numeric_code": "4221",
    "title": "Secure Programming and Penetration Testing",
    "description": "Techniques for web application penetration testing, secure software development techniques for network based applications. Automated approaches such as static code analysis and application scanning are also discussed.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4246",
    "alpha_code": "ITIS",
    "numeric_code": "4246",
    "title": "Competitive Cyber Defense",
    "description": "Hands-on experience with designing, deploying, securing, and defending enterprise network services. Topics include: securing network communication, single sign-on services, firewall and IDS deployment, security policy design and development, log analysis, securing critical network infrastructure, and network access control policies. Students are expected to demonstrate their ability to defend these services against adversary attacks.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4250",
    "alpha_code": "ITIS",
    "numeric_code": "4250",
    "title": "Computer Forensics",
    "description": "The identification, extraction, documentation, interpretation, and preservation of computer media for evidentiary purposes and/or root cause analysis. Topics include: techniques for discovering digital evidence; responding to electronic incidents; tracking communications through networks; understanding electronic media, crypto-literacy, data hiding, hostile code and Windows and UNIX system forensics; and the role of forensics in the digital environment.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4260",
    "alpha_code": "ITIS",
    "numeric_code": "4260",
    "title": "Introduction to Security Analytics",
    "description": "Focuses on security related sense-making and decision-making based on data analytics techniques. Topics include: data cleaning and storage techniques, introduction to R, clustering analysis and statistical inference for security; log analysis; event correlation, anomaly detection, cyber threat intelligence, and use of public cybersecurity information resources.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4261",
    "alpha_code": "ITIS",
    "numeric_code": "4261",
    "title": "Introduction to Secured Cloud Computing",
    "description": "Design and deployment of secure and robust cloud computing solutions. Instructions will rely on hands-on labs. It focuses on selecting appropriate components in the cloud and securely configuring them to support a specific application.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4270",
    "alpha_code": "ITIS",
    "numeric_code": "4270",
    "title": "Artificial Intelligence Risk Management",
    "description": "Understand risks of AI in enterprise applications and risk mitigation methods. Topics covered include: AI risk frameworks, AI governance, threat modeling and detection, risks in data pipelines, risks in integration and adoption, and risks in maintenance of AI based applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4271",
    "alpha_code": "ITIS",
    "numeric_code": "4271",
    "title": "Secure and Trustworthy Artificial Intelligence",
    "description": "Explores the security, privacy, and ethical challenges in AI and machine learning systems. Designed for advanced students, it covers AI risk assessment, adversarial machine learning, and trustworthy AI deployment. Through lectures, case studies, and hands-on projects, students will learn to identify vulnerabilities, implement defenses, and design trustworthy AI systems. By the end, they will be equipped to develop and deploy AI responsibly in real-world scenarios.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4310",
    "alpha_code": "ITIS",
    "numeric_code": "4310",
    "title": "Web Mining",
    "description": "Topics include: measuring and modeling the Web; crawling, Web search and information retrieval; unsupervised learning, supervised learning, semi-supervised learning in Web context; social network analysis and hyperlink analysis; text parsing and knowledge representation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4350",
    "alpha_code": "ITIS",
    "numeric_code": "4350",
    "title": "Design Prototyping",
    "description": "Introduction to theory and approaches for rapid prototyping in interface design. Explores theoretical constructs behind rapid prototyping and how it relates to Human-Computer Interaction. Students study evolutionary prototyping. This begins with low fidelity prototyping techniques such sketching and paper prototyping, and progressively iterate through higher fidelity prototyping techniques using digital tools. In addition to software prototyping, the course also provides an introduction to physical prototyping.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4353",
    "alpha_code": "ITIS",
    "numeric_code": "4353",
    "title": "Social Technology Design",
    "description": "Social media platforms such as Wikipedia, Facebook, TikTok, Discord, Twitch, and YouTube are among the most popular in the world. They feature some of the most interesting social interactions and social dynamics that continue to fascinate computing and informatics researchers. This course will examine designs for these and other technologies, principles of online communities, and the social impact of spending at least part of our lives online. Students will summarize and reflect on many online readings, participate in in-class activities and discussion, give in-class presentations, and complete 2-3 assignments and a small-group project. This course does not require any technical or design experience. However, skills in statistical data analysis, machine learning, programming, social-behavioral sciences, or interaction design are a plus.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4355",
    "alpha_code": "ITIS",
    "numeric_code": "4355",
    "title": "Accessible Design and Implementation",
    "description": "Introduction to foundational principles of accessibility, as well as accessible practices in design and development of computing interfaces and applications. Accessibility focuses on enabling as many people as possible to use facilities, systems, and services, even when some people's abilities are limited in some way, such as for persons with disabilities. Proactive design and development to support different ways of interacting with computing applications provides broader access and better experiences for more users. This course provides a foundational understanding of disability and assistive technology, legal considerations, and best practices for accessible design and development in computing applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4358",
    "alpha_code": "ITIS",
    "numeric_code": "4358",
    "title": "Physical Computing",
    "description": "Physical computing considers tangible, embedded, and embodied ways that computing systems can interact directly with people and the physical world, such as in smart products and environments, wearable computing, or Internet of Things devices. This involves the design and development of physical forms using digital fabrication approaches, such as 3D printing, laser cutting, or Computer Numerical Control (CNC) techniques. It also involves the design and development of interactive systems that interact through physical forms by employing physical / sensory inputs and outputs. The course provides foundations in digital design and digital fabrication, small computing systems and programming, physical prototyping with sensors and effectors, as well as elements of user experience design for tangible computing systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4360",
    "alpha_code": "ITIS",
    "numeric_code": "4360",
    "title": "Human-Centered Artificial Intelligence",
    "description": "Explores the intersection of artificial intelligence and human-centered design, equipping students with the knowledge and skills to develop AI systems that are not only technically advanced but also ethical, responsible, and human-centric. Through a blend of theory and practical application, students will learn about AI technologies, ethical considerations, and methods for incorporating human perspectives. They will learn to create AI systems that align with user needs and societal values, applying principles of transparency, fairness, and accountability. The course covers key topics such as interpretability, bias mitigation, and user-centered AI interface design. Additionally, students will engage in real-world case studies and projects, where they will develop AI solutions that address genuine human needs while navigating the complexities of AI ethics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4390",
    "alpha_code": "ITIS",
    "numeric_code": "4390",
    "title": "Interaction Design Projects",
    "description": "Project-based learning development of the skills essential for designing and implementing innovative and user-centric digital experiences. Students will learn to design low and high-fidelity prototypes, leveraging versatile platforms, to conceptualize and iterate on interactive solutions, and implementing user interfaces using libraries such as ReactJS, gaining proficiency in creating responsive and engaging web applications. Emphasizing collaboration, students will work in teams on a semester-long project, integrating ethical principles and usability considerations into their designs.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4420",
    "alpha_code": "ITIS",
    "numeric_code": "4420",
    "title": "Usable Security and Privacy",
    "description": "Much of the work into security and privacy solutions ignore a critical element - the human who must interact with those solutions. In this course, privacy and security from a user-centered point of view is investigated. How do people think about privacy and security? How do they interact with current applications and solutions? What should be considered in designing user-friendly security systems? A variety of usability and user-interface issues related to privacy and security, as well as an examination of potential designs and solutions, are introduced.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-4990",
    "alpha_code": "ITIS",
    "numeric_code": "4990",
    "title": "Undergraduate Research",
    "description": "Undergraduate research under the supervision and direction of a faculty member.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5010",
    "alpha_code": "ITIS",
    "numeric_code": "5010",
    "title": "Topics in Software and Information Systems",
    "description": "Topics in software and information systems selected to supplement the regular course offerings.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5101",
    "alpha_code": "ITIS",
    "numeric_code": "5101",
    "title": "Foundations of Programming",
    "description": "Takes students from no experience in programming to having an understanding of how to produce software that is relevant to their domain knowledge. Students learn to think about problem solutions that are systematic and repeatable (algorithms), and translatable to code. Topics include: Algorithmic thinking; Programming with primitive data types; Introduction to Object-Oriented programming; Recovering gracefully from errors and exceptions; Unit testing; Recursion; ADTs (Stacks & Queues, Linked Nodes, Lists, Trees, Hash Functions); Introduction to Big O Analysis and ADTs; Sorting and Searching.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5135",
    "alpha_code": "ITIS",
    "numeric_code": "5135",
    "title": "Web-based Application Design and Development",
    "description": "Students learn to design and develop interactive webpages with significant focus on programming. Topics include: components of a web application, web design, and development guidelines, coding with programming languages used for web applications, manipulation of the Document Object Model (DOM), event-driven programming, asynchronous exchange of data, and web accessibility. By the end of the course, students develop an interactive and accessible website with practical intent.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5164",
    "alpha_code": "ITIS",
    "numeric_code": "5164",
    "title": "AI-Assisted Software Engineering",
    "description": "Explores the integration of Artificial Intelligence (AI) with software development, covering multiple phases of the Software Development Lifecycle (SDLC), including planning, designing, coding, debugging, refactoring, testing, deployment, and management. Students will learn practical knowledge of using AI for software creation, as well as a critical mindset to evaluate, compare, critique, validate, recommend, and manage AI solutions for software development in organizations of various sizes.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5166",
    "alpha_code": "ITIS",
    "numeric_code": "5166",
    "title": "Backend Application Development",
    "description": "Core principles and advanced techniques of backend development. Through hands-on projects, students will learn API development, secure authentication methods, and deployment strategies using containerization and continuous integration/ deployment pipelines.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5180",
    "alpha_code": "ITIS",
    "numeric_code": "5180",
    "title": "Mobile Application Development",
    "description": "Mobile platforms are at the center of attention of users and organizations nowadays. Most organizations and businesses are rapidly migrating toward the cloud and need to provide a fast and easy mechanism for users to stay connected to their services. Mobile applications are the top trend nowadays given the high variety of new mobile devices and platforms such as Apple's iOS and Google's Android. In this course, students are introduced to the foundations of mobile development and its unique requirements and constraints. Students design and build a variety of mobile applications with a hands-on and projectbased approach.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5210",
    "alpha_code": "ITIS",
    "numeric_code": "5210",
    "title": "Introduction to Identity & Access Management",
    "description": "Explores the principles and technologies of digital identity across enterprises, government, education, healthcare, and consumer ecosystems. Students will examine authentication, authorization, role-based access, and identity governance, with attention to cloud, mobile, and regulatory challenges. Hands-on labs and case studies provide practical experience in designing IAM solutions that balance security, usability, and compliance. Graduates will understand IAM's role in cybersecurity, organizational resilience, and digital trust.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5221",
    "alpha_code": "ITIS",
    "numeric_code": "5221",
    "title": "Secure Programming and Penetration Testing",
    "description": "Techniques for web application penetration testing, secure software development techniques for network based applications. Automated approaches such as static code analysis and application scanning are also discussed.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5246",
    "alpha_code": "ITIS",
    "numeric_code": "5246",
    "title": "Competitive Cyber Defense",
    "description": "Hands-on experience with designing, deploying, securing, and defending enterprise network services. Topics include: securing network communication, single-sign-on services, firewall and IDS deployment, security policy design and development, log analysis, securing critical network infrastructure, network access control policies, penetration testing tools, secure information flow, and secrets management. Students are expected to demonstrate their ability to defend these services against adversary attacks.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5250",
    "alpha_code": "ITIS",
    "numeric_code": "5250",
    "title": "Computer Forensics",
    "description": "digital evidence; responding to electronic incidents; tracking communications through networks; understanding electronic media, crypto-literacy, data hiding, hostile code, and Windows and UNIX system forensics; and the role of forensics in the digital environment.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5260",
    "alpha_code": "ITIS",
    "numeric_code": "5260",
    "title": "Introduction to Security Analytics",
    "description": "Focuses on security-related sense-making and decision-making based on data analytics techniques. Topics include: data cleaning and storage techniques, IDS/IPS, machine learning for security; log analysis; event correlation, anomaly detection, cyber threat intelligence, and use of public cybersecurity information resources.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5261",
    "alpha_code": "ITIS",
    "numeric_code": "5261",
    "title": "Introduction to Secured Cloud Computing",
    "description": "Design and deployment of secure and robust cloud computing solutions. Instructions will rely on hands-on labs. It focuses on selecting appropriate components in the cloud and securely configuring them to support a specific application.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5270",
    "alpha_code": "ITIS",
    "numeric_code": "5270",
    "title": "Artificial Intelligence Risk Management",
    "description": "Understand risks of AI in enterprise applications and risk mitigation methods. Topics covered include: AI risk frameworks, AI governance, threat modeling and detection, risks in data pipelines, risks in integration and adoption, and risks in maintenance of AI based applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5271",
    "alpha_code": "ITIS",
    "numeric_code": "5271",
    "title": "Secure and Trustworthy Artificial Intelligence",
    "description": "Explores the security, privacy, and ethical challenges in AI and machine learning systems. Designed for advanced students, it covers AI risk assessment, adversarial machine learning, and trustworthy AI deployment. Through lectures, case studies, and hands-on projects, students will learn to identify vulnerabilities, implement defenses, and design trustworthy AI systems. By the end, they will be equipped to develop and deploy AI responsibly in real-world scenarios.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5280",
    "alpha_code": "ITIS",
    "numeric_code": "5280",
    "title": "Advanced Mobile App Dev",
    "description": "Exploration of a wide range of mobile application development concepts, frameworks, and patterns. Introduction to real world mobile application projects in partnership with university and industrial partners, as well as Agile Development concepts and up-to-date Agile and team management tools. The course is project-based; students are paired with a subject matter expert and work on a single project throughout the semester, which is expected to result in a functioning mobile app prototype.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5310",
    "alpha_code": "ITIS",
    "numeric_code": "5310",
    "title": "Web Mining",
    "description": "Topics include: measuring and modeling the Web; crawling, Web search and information retrieval; unsupervised learning, supervised learning,semi-supervised learning in Web context; social network analysis and hyperlink analysis; text parsing and knowledge representation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5331",
    "alpha_code": "ITIS",
    "numeric_code": "5331",
    "title": "Web-based Mobile & IoT Firmware Security",
    "description": "An introduction to recent security topics in web-based mobile and Internet of Things (IoT) software security. Explores vulnerability types, development of vulnerable app testbeds, exploit creation, and software defenses.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5350",
    "alpha_code": "ITIS",
    "numeric_code": "5350",
    "title": "Design Prototyping",
    "description": "Introduction to theory and approaches for rapid prototyping in interface design. Explores theoretical constructs behind rapid prototyping and how it relates to Human-Computer Interaction. Students study evolutionary prototyping. This begins with low fidelity prototyping techniques such sketching and paper prototyping, and progressively iterate through higher fidelity prototyping techniques using digital tools. In addition to software prototyping, the course also provides an introduction to physical prototyping.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5353",
    "alpha_code": "ITIS",
    "numeric_code": "5353",
    "title": "Social Technology Design",
    "description": "Social media platforms such as Wikipedia, Facebook, TikTok, Discord, Twitch, and YouTube are among the most popular in the world. They feature some of the most interesting social interactions and social dynamics that continue to fascinate computing and informatics researchers. This course will examine designs for these and other technologies, principles of online communities, and the social impact of spending at least part of our lives online. Graduate students will help lead in-class activities and discussion. They also will summarize and reflect on online readings, give presentations, and complete 2-3 assignments and a small-group project. This course does not require any technical or design experience. However, skills in statistical data analysis, machine learning, programming, social-behavioral sciences, or interaction design are a plus.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5355",
    "alpha_code": "ITIS",
    "numeric_code": "5355",
    "title": "Accessible Design and Implementation",
    "description": "Introduction to foundational principles of accessibility, as well as accessible practices in design and development of computing interfaces and applications. Accessibility focuses on enabling as many people as possible to use facilities, systems, and services, even when some people's abilities are limited in some way, such as for persons with disabilities. Proactive design and development to support different ways of interacting with computing applications provides broader access and better experiences for more users. This course provides a foundational understanding of disability and assistive technology, legal considerations, and best practices for accessible design and development in computing applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5358",
    "alpha_code": "ITIS",
    "numeric_code": "5358",
    "title": "Physical Computing",
    "description": "Physical computing considers tangible, embedded, and embodied ways that computing systems can interact directly with people and the physical world, such as in smart products and environments, wearable computing, or Internet of Things devices. This involves the design and development of physical forms using digital fabrication approaches, such as 3D printing, laser cutting, or Computer Numerical Control (CNC) techniques. It also involves the design and development of interactive systems that interact through physical forms by employing physical / sensory inputs and outputs. The course provides foundations in digital design and digital fabrication, small computing systems and programming, physical prototyping with sensors and effectors, as well as elements of user experience design for tangible computing systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5360",
    "alpha_code": "ITIS",
    "numeric_code": "5360",
    "title": "Human-Centered AI",
    "description": "Explores the intersection of artificial intelligence and human-centered design, equipping students with the knowledge and skills to develop AI systems that are not only technically advanced but also ethical, responsible, and human-centric. Through a blend of theory and practical application, students will learn about AI technologies, ethical considerations, and methods for incorporating human perspectives. They will learn to create AI systems that align with user needs and societal values, applying principles of transparency, fairness, and accountability. The course covers key topics such as interpretability, bias mitigation, and user-centered AI interface design. Graduate students will help lead real-world case studies and projects, where they will develop AI solutions that address genuine human needs while navigating the complexities of AI ethics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-5390",
    "alpha_code": "ITIS",
    "numeric_code": "5390",
    "title": "Interaction Design Projects",
    "description": "Students will engage in project-based learning developing the skills essential for designing and implementing innovative and user-centric digital experiences. Students will learn to design low and high-fidelity prototypes, leveraging versatile platforms, to conceptualize and iterate on interactive solutions. Building on this foundation, they will learn to implement user interfaces using ReactJS, gaining proficiency in creating responsive and engaging web applications. Emphasizing collaboration, students will work in teams on a semester-long project, integrating ethical principles and usability considerations into their designs.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6010",
    "alpha_code": "ITIS",
    "numeric_code": "6010",
    "title": "Topics in Software & Info Syst",
    "description": "Topics in software and information systems selected to supplement the regular course offerings.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6110",
    "alpha_code": "ITIS",
    "numeric_code": "6110",
    "title": "Agent-Based Modeling",
    "description": "Discusses the definition of an agent-based model, the components of a model, the implementation of a model, the comparison of an agent-based model to an equation?based model, the relationship to complex adaptive systems, and the details of how to use NetLogo to actually implement a model. Identifies when agent-based modeling is preferred over equation-based modeling. Also describes similarities and differences between the two techniques. After taking this course, students, once a complex adaptive system has been identified, are able to identify a suitable environment for a model, identify the key agents of the system, identify the key behaviors of those agents, and implement a model to illustrate the complex adaptive nature of the system with NetLogo.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6112",
    "alpha_code": "ITIS",
    "numeric_code": "6112",
    "title": "Software Syst Des & Impl",
    "description": "Introduction to the techniques involved in the planning and implementation of large software systems. Emphasis on human interface aspects of systems. Planning software projects; software design process; top-down design; modular and structured design; management of software projects; testing of software; software documentation; choosing a language for software system.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6120",
    "alpha_code": "ITIS",
    "numeric_code": "6120",
    "title": "Applied Databases",
    "description": "Identification of business database needs; requirements specification; relational database model; SQL; E-R modeling; database design, implementation, and verification; distributed databases; databases replication; object-oriented databases; data warehouses; OLAP; data mining; security of databases; vendor selection; DBMS product comparison; database project management; tools for database development, integration, and transaction control.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6150",
    "alpha_code": "ITIS",
    "numeric_code": "6150",
    "title": "Software Assurance",
    "description": "An introduction to software assurance education and research. Topics include: the security of software across the development life cycle that addresses trustworthiness, predictable execution and conformance. Various aspects of secure software requirements, design, construction, verification, and validation, process and engineering management are focused on as they relate to secure software development. Students gain hands-on experience in various techniques and tools as part of a semesterlong project in addition to other assignments.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6162",
    "alpha_code": "ITIS",
    "numeric_code": "6162",
    "title": "Knowledge Discovery in Databases",
    "description": "Exploration of the entire knowledge discovery process. Topics include: setting up a problem, data preprocessing and warehousing, data mining in search for knowledge, knowledge evaluation, visualization and application in decision making. A broad range of systems, such as OLAP, LERS, DatalogicR+, C4.5, AQ15, Forty-Niner, CN2, QRAS, and discretization algorithms are also covered.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6163",
    "alpha_code": "ITIS",
    "numeric_code": "6163",
    "title": "Data Warehousing",
    "description": "Topics include: use of data in discovery of knowledge and decision making; the limitations of relational databases and SQL queries; the warehouse data models: multidimensional, star, snowflake; architecture of data warehouse and the process of warehouse construction; data consolidation from various sources; optimization; techniques for data transformation and knowledge extraction; relations with enterprise modeling.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6167",
    "alpha_code": "ITIS",
    "numeric_code": "6167",
    "title": "Network Security",
    "description": "Examines the issues related to network security. Topics include: network security background and motivation, network centric threats, network authentication and identification, network security protocols, firewall, IDS, security in wireless environments, email security, instant message security, network application security, and network based storage security. There are heavy lab based components in this course.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6177",
    "alpha_code": "ITIS",
    "numeric_code": "6177",
    "title": "System Integration",
    "description": "Examines the issues related to system integration. Topics include: data integration, business process integration, integration architecture, middleware, system security, and system management.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6180",
    "alpha_code": "ITIS",
    "numeric_code": "6180",
    "title": "Foundations of Health Informatics",
    "description": "An overview of foundational concepts and methods in healthcare systems, technologies, and policies that are critical for successful research in health informatics. Students explore recurring themes, issues, and applications most frequently encountered in the field. The course is both technical and rigorous, and will involve both theoretical analysis and substantial projects. Topic include: an overview of issues, systems and technologies in health informatics and in-depth discussion of data standards, data integration, data analytics, and evaluation methods. Students who take this course gain the skills and knowledge necessary to conduct research in health informatics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6188",
    "alpha_code": "ITIS",
    "numeric_code": "6188",
    "title": "Text Mining and Information Retrieval",
    "description": "General computational techniques for analyzing large amounts of text data as well as basic techniques for information retrieval. By introducing text mining (TM) and information retrieval (IR) in a unified framework, this course emphasizes the importance of integration of IR and TM needed to build the two major types of text information systems, i.e., search engines (such as Google, MS Bing, etc.) and text analytics systems, for text information access and text analysis.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6200",
    "alpha_code": "ITIS",
    "numeric_code": "6200",
    "title": "Prin Info Security & Privacy",
    "description": "Topics include: security concepts and mechanisms; security technologies; authentication mechanisms; mandatory and discretionary controls; basic cryptography and its applications; database security, intrusion detection and prevention; assurance requirement, assurance class, evaluation methods and assurance maintenance; anonymity and privacy issues for information systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6210",
    "alpha_code": "ITIS",
    "numeric_code": "6210",
    "title": "Access Control & Security Arch",
    "description": "Discusses objectives, formal models, and mechanisms for access control; and access control on commercial off-the-shelf (COTS) systems. Examines the issues related to security architectures and technologies for authorization. Topics include: cryptographic infrastructure, distributed systems security architectures, database systems security architectures, Internet security architectures, network security architectures and e-commerce security architectures.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6214",
    "alpha_code": "ITIS",
    "numeric_code": "6214",
    "title": "Usable Security and Privacy",
    "description": "Much of the work into security and privacy solutions ignore a critical element: the human who must interact with those solutions. In this course, we investigate privacy and security from a user-centered point of view. How do people think about privacy and security? How do they interact with current applications and solutions? What should be considered in designing user-friendly security systems? This course introduces students to a variety of usability and user interface issues related to privacy and security as well as examine potential designs and solutions.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6216",
    "alpha_code": "ITIS",
    "numeric_code": "6216",
    "title": "Intro to Cognitive Science",
    "description": "Multiple perspectives on the study of intelligent systems. Broad coverage of such topics as philosophy of mind; human memory processes; reasoning and problem solving; artificial intelligence; language processing (human and machine); neural structures and processes; and vision. Also included is participation in the cognitive science seminar.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6220",
    "alpha_code": "ITIS",
    "numeric_code": "6220",
    "title": "Data Privacy",
    "description": "Topics include: privacy concepts, policies, and mechanisms; identity, anonymity, and confidentiality; private data analysis and database sanitization; privacy-preserving data mining techniques including k-anonymity, randomization, and secure function evaluation; privacy issues in social networks, RFID, and healthcare applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6230",
    "alpha_code": "ITIS",
    "numeric_code": "6230",
    "title": "Enterprise and Infrastructure Protection",
    "description": "Methodologies, tools, and technologies that are important for protecting data and network security in both enterprises and critical infrastructures. Topics include: the prevent-detect-response strategy for enterprise security, policies, techniques, processes and methodologies for risk assessment and management, infrastructure reconnaissance and vulnerability analysis, basics of forensics, methodologies for continuous operation and recovery from disasters.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6240",
    "alpha_code": "ITIS",
    "numeric_code": "6240",
    "title": "Applied Cryptography",
    "description": "Provides students with an understanding of modern cryptographic techniques, algorithms and protocols that are of fundamental importance to the design and implementation of security critical applications. Covers not only standard cryptographic techniques, but also exposes students to the latest advances in applied cryptography. Topics include: secret and public key ciphers, stream ciphers, one-way hashing algorithms, authentication and identification, digital signatures, key establishment and management, secret sharing and data recovery, public key infrastructures, and efficient implementation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6252",
    "alpha_code": "ITIS",
    "numeric_code": "6252",
    "title": "Security and Privacy as Economics",
    "description": "Economics of cybersecurity addresses structural incentive design, behavioral, and organizational challenges in cybersecurity. Basic economic theories and methods are applied to classic failures, enduring problems, and specific current incidents in cybersecurity and privacy.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6260",
    "alpha_code": "ITIS",
    "numeric_code": "6260",
    "title": "Quantum Information Theory",
    "description": "The fundamental concepts and algorithms of quantum mechanics, quantum computation, quantum information theory, and post quantum cryptography. Topics include: quantum mechanics, quantum states, quantum entanglement, quantum measurement, qubits, quantum computation, universal quantum gates, reversible computation, quantum algorithms, quantum Fourier transform, quantum search, quantum computers, quantum noise and quantum operations, quantum error-correction, and post-quantum cryptography.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6268",
    "alpha_code": "ITIS",
    "numeric_code": "6268",
    "title": "Wireless Network Security",
    "description": "Introduction to the state-of-art techniques in wireless security. Topics include: Secure and resilient data aggregation, Key pre-distribution and management, Security in group communication, Trust establishment and management, Denial-of-service attacks, Secure routing, Secure localization and information privacy, and more. The application environments cover mobile ad hoc networks, sensor networks, Internet of Things, Cyber Physical Systems, and Cellular Networks.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6270",
    "alpha_code": "ITIS",
    "numeric_code": "6270",
    "title": "BlockChain, Cryptocurrency, and Distributed Ledger Technologies",
    "description": "Provides an understanding of the fundamental concepts and technologies of distributed ledger technologies (DLT), blockchains, consensus techniques, cryptocurrency, and smart contracts. Topics include: blockchains, cryptocurrency, distributed ledger technologies, smart contract programming languages, and their applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6300",
    "alpha_code": "ITIS",
    "numeric_code": "6300",
    "title": "Human-Centered Design",
    "description": "Introduces and provides experience in concepts and methods for human-computer interaction, with an emphasis on methods for human-centered design and evaluation of user experiences with IT. Topics include: design principles, need finding, design prototypes, and evaluation of interaction designs to make them compatible with human capabilities and expectation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6318",
    "alpha_code": "ITIS",
    "numeric_code": "6318",
    "title": "Personalization and Recommender Systems",
    "description": "An introduction to the application of personalization and recommender systems techniques in information systems. Topics include: historical, individual and commercial perspectives; underlying approaches to content-based and collaborative recommendation techniques for building user models; acceptance issues; and casestudies drawn from research prototypes and commercially deployed systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6320",
    "alpha_code": "ITIS",
    "numeric_code": "6320",
    "title": "Cloud Data Storage",
    "description": "The design and implementation of cloud storage and big data systems and the architecture and characteristics of components on which cloud storage systems are built. Topics include: storage device hardware, file systems, mirroring and RAID, array coding techniques, storage area networks (SAN), network-attached storage (NAS), cloud storage and big data, DB in clouds, relational storage models, key value stores and other No-SQL mechanisms, data consistency and availability in the cloud, cloud data privacy and security.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6322",
    "alpha_code": "ITIS",
    "numeric_code": "6322",
    "title": "Complex Adaptive Systems",
    "description": "No course description is available.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6326",
    "alpha_code": "ITIS",
    "numeric_code": "6326",
    "title": "Network Science",
    "description": "Network Science helps students design faster, more resilient communication networks; revise infrastructure systems such as electrical power grids, telecommunications networks, and airline routes; model market dynamics; understand synchronization in biological systems; and analyze social interactions among people. It examines the various kinds of networks (regular, random, small-world, influence, scale-free, and social) and applies network processes and behaviors to emergence, epidemics, synchrony, and risk. This course integrates concepts across computer science, biology, physics, social network analysis, economics, and marketing.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6328",
    "alpha_code": "ITIS",
    "numeric_code": "6328",
    "title": "Systems Dynamics",
    "description": "Introduction to systems thinking and the systems dynamics world view, tools for eliciting and mapping the structure and dynamics of complex systems, tools for modeling and simulation of complex systems, and procedures for testing and improving models. Helps students outline and evaluate dynamic relationships and factors that influence organizations' performance, market position, decision-making, and policy evaluations. Integrates concepts across information systems, computer science, business, engineering, economics, and social sciences. Based on 3-hour weekly lectures and hands-on project assignment.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6330",
    "alpha_code": "ITIS",
    "numeric_code": "6330",
    "title": "Malware Analysis",
    "description": "Introduction to the most important topics in malware analysis, including system security basics, malware concept/classification, attacks, static analysis, dynamic analysis, sandboxes, emulators, and virtual machine introspection. Students finish a series of hands-on labs in order to learn how to use common analysis tools to dissect real-world malware in a prebuilt environment. Students are also exposed to the challenges imposed by malware attempt to evade or thwart analysis.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6336",
    "alpha_code": "ITIS",
    "numeric_code": "6336",
    "title": "Software Engineering for AI-Enabled Systems",
    "description": "Bridges software engineering and AI development, focusing on key aspects such as understanding AI model requirements and system constraints. It emphasizes strategically planning AI component integration, including modern generative AI components such as LLMs, within AI-enabled systems. Topics cover the deployment of AI applications via APIs, connecting applications with tools and external resources, implementation of advanced architectural patterns such as Retrieval-Augmented Generation (RAG) for efficient factual grounding, and the design and deployment of multi-agent systems. The course also ensures responsible and reliable development using machine and deep learning techniques, emphasizing the role of software architecture and quality assurance in maintaining robust models beyond accuracy across various development stages while mitigating the effects of data drift. It also highlights the importance of explainability and interpretability, moving beyond the traditional \"black box\" view of AI models, and provides hands-on experience with debugging, design considerations, and thorough system-level testing. It requires a foundational understanding of machine learning and deep learning and intermediate programming skills.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6342",
    "alpha_code": "ITIS",
    "numeric_code": "6342",
    "title": "Info Tech Project Mgmt",
    "description": "Introduction to problems associated with managing information technology projects involving, particularly, integration of systems, development of client-specific solutions, and project justification. Moves beyond the classic techniques of project management and integrate communication software/systems, multi-site, multiclient facilities projects, cultural issues involved with managing interdisciplinary teams, and the effect of rapid technological obsolescence on project justification, funding and continuance.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6362",
    "alpha_code": "ITIS",
    "numeric_code": "6362",
    "title": "Info Tech Eth, Pol & Secur",
    "description": "Management of Information technology involves understanding the broader issues of ethics, policy and security. The growth in Internet usage and E-commerce require IT professionals to consider issues pertaining to data protection, regulation, and appropriate use and dissemination of information. The course is designed to be team-taught by professionals in the field.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6400",
    "alpha_code": "ITIS",
    "numeric_code": "6400",
    "title": "ITIS 6400",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6415",
    "alpha_code": "ITIS",
    "numeric_code": "6415",
    "title": "Cybersecurity Clinic",
    "description": "Provides students with hands-on, experiential learning through direct engagement with a local small business, non-profit, or government organization. Students will work in teams to provide cybersecurity risk assessments under the supervision of the instructor and coaches. Graduate or advanced students may also be asked to develop new policies or to provide technical assistance. This course simulates a real-world consulting environment, emphasizing professionalism, collaborative thinking, and communication skills to address the cybersecurity challenges faced by under-resourced organizations. Students can use this as a capstone course with permission of their program director.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6498",
    "alpha_code": "ITIS",
    "numeric_code": "6498",
    "title": "IT Internship Project",
    "description": "This course gives academic credit for a department-approved internship during which a student completes a team-based project within an IT organization.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6820",
    "alpha_code": "ITIS",
    "numeric_code": "6820",
    "title": "Cybersecurity Project",
    "description": "Focuses on the development of cybersecurity projects with an organization. Students must be employed within an organization and propose a project they will pursue as part of their employment. Project deliverables and goals must be clearly described in a syllabus that is agreed upon between the student, faculty mentor, and an industrial advisor identified by the student prior to registering in the course. A project summary report and presentation will be submitted at the end of the course.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-6880",
    "alpha_code": "ITIS",
    "numeric_code": "6880",
    "title": "Individual Study",
    "description": "With the direction of a faculty member, students plan and implement appropriate objectives and learning activities to develop specific areas of expertise through research, reading, and individual projects.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itis-6991",
    "alpha_code": "ITIS",
    "numeric_code": "6991",
    "title": "Information Technology Thesis",
    "description": "Graduate thesis research. A detailed exploration of an area of information technology chosen for thesis research.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itis-6999",
    "alpha_code": "ITIS",
    "numeric_code": "6999",
    "title": "SFS Research",
    "description": "Research for CyberCorps Scholarship for Service (SFS) program.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8010",
    "alpha_code": "ITIS",
    "numeric_code": "8010",
    "title": "Topics in Software & Info Syst",
    "description": "Topics in software and information systems selected to supplement the regular course offerings.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8110",
    "alpha_code": "ITIS",
    "numeric_code": "8110",
    "title": "Agent-Based Modeling",
    "description": "Discusses the definition of an agent-based model, the components of a model, the implementation of a model, the comparison of an agent-based model to an equation?based model, the relationship to complex adaptive systems, and the details of how to use NetLogo to actually implement a model. Identifies when agent-based modeling is preferred over equation-based modeling. Also describes similarities and differences between the two techniques. After taking this course, students, once a complex adaptive system has been identified, are able to identify a suitable environment for a model, identify the key agents of the system, identify the key behaviors of those agents, and implement a model to illustrate the complex adaptive nature of the system with NetLogo.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8112",
    "alpha_code": "ITIS",
    "numeric_code": "8112",
    "title": "Software Syst Des & Impl",
    "description": "Introduction to the techniques involved in the planning and implementation of large software systems. Emphasis on human interface aspects of systems. Planning software projects; software design process; top-down design; modular and structured design; management of software projects; testing of software; software documentation; choosing a language for software system.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8120",
    "alpha_code": "ITIS",
    "numeric_code": "8120",
    "title": "Applied Databases",
    "description": "Identification of business database needs; requirements specification; relational database model; SQL; E-R modeling; database design, implementation, and verification; distributed databases; databases replication; object-oriented databases; data warehouses; OLAP; data mining; security of databases; vendor selection; DBMS product comparison; database project management; tools for database development, integration, and transaction control.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8150",
    "alpha_code": "ITIS",
    "numeric_code": "8150",
    "title": "Software Assurance",
    "description": "An introduction to software assurance education and research. Topics include: the security of software across the development life cycle that addresses trustworthiness, predictable execution and conformance. Various aspects of secure software requirements, design, construction, verification, and validation, process and engineering management are focused on as they relate to secure software development. Students gain hands-on experience in various techniques and tools as part of a semesterlong project in addition to other assignments.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8167",
    "alpha_code": "ITIS",
    "numeric_code": "8167",
    "title": "Network & Info Security",
    "description": "Examines the issues related network and information security. Topics include: concepts, security attacks and risks, security architectures, security policy management, security mechanisms, cryptographic algorithms, security standards, security system interoperation and case studies of the current major security systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8180",
    "alpha_code": "ITIS",
    "numeric_code": "8180",
    "title": "Foundations of Health Informatics",
    "description": "An overview of foundational concepts and methods in healthcare systems, technologies, and policies that are critical for successful research in health informatics. Students explore recurring themes, issues, and applications most frequently encountered in the field. The course is both technical and rigorous, and will involve both theoretical analysis and substantial projects. Topic include: an overview of issues, systems and technologies in health informatics and in-depth discussion of data standards, data integration, data analytics, and evaluation methods. Students who take this course gain the skills and knowledge necessary to conduct research in health informatics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8200",
    "alpha_code": "ITIS",
    "numeric_code": "8200",
    "title": "Prin Info Security & Privacy",
    "description": "Topics include: security concepts and mechanisms; security technologies; authentication mechanisms; mandatory and discretionary controls; basic cryptography and its applications; intrusion detection and prevention; information systems assurance; anonymity and privacy issues for information systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8210",
    "alpha_code": "ITIS",
    "numeric_code": "8210",
    "title": "Access Control & Security Arch",
    "description": "Discusses objectives, formal models, and mechanisms for access control; and access control on commercial off-the-shelf (COTS) systems. Examines the issues related to security architectures and technologies for authorization. Topics include: cryptographic infrastructure, distributed systems security architectures, Internet security architectures, network security architectures and e-commerce security architectures.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8214",
    "alpha_code": "ITIS",
    "numeric_code": "8214",
    "title": "Usable Security and Privacy",
    "description": "Much of the work into security and privacy solutions ignore a critical element: the human who must interact with those solutions. In this course, we investigate privacy and security from a user-centered point of view. How do people think about privacy and security? How do they interact with current applications and solutions? What should be considered in designing user-friendly security systems? This course introduces students to a variety of usability and user interface issues related to privacy and security as well as examine potential designs and solutions.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8220",
    "alpha_code": "ITIS",
    "numeric_code": "8220",
    "title": "Data Privacy",
    "description": "Topics include: privacy concepts, policies, and mechanisms; identity, anonymity, and confidentiality; private data analysis and database sanitization; privacy-preserving data mining techniques including k-anonymity, randomization, and secure function evaluation; privacy issues in social networks, RFID, and healthcare applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8230",
    "alpha_code": "ITIS",
    "numeric_code": "8230",
    "title": "Enterprise and Infrastructure Protection",
    "description": "Methodologies, tools, and technologies that are important for protecting data and network security in both enterprises and critical infrastructures. Topics include: the prevent-detect-response strategy for enterprise security, policies, techniques, processes and methodologies for risk assessment and management, infrastructure reconnaissance and vulnerability analysis, basics of forensics, methodologies for continuous operation and recovery from disasters.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8240",
    "alpha_code": "ITIS",
    "numeric_code": "8240",
    "title": "Applied Cryptography",
    "description": "Provides students with an understanding of modern cryptographic techniques, algorithms and protocols that are of fundamental importance to the design and implementation of security critical applications. The course not only covers standard cryptographic techniques, but also exposes students to the latest advances in applied cryptography. Topics include: secret and public key ciphers, stream ciphers, oneway hashing algorithms, authentication and identification, digital signatures, key establishment and management, secret sharing and data recovery, public key infrastructures, and efficient implementation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8252",
    "alpha_code": "ITIS",
    "numeric_code": "8252",
    "title": "Security and Privacy as Economics",
    "description": "Economics of cybersecurity addresses structural incentive design, behavioral, and organizational challenges in cybersecurity. Basic economic theories and methods are applied to classic failures, enduring problems, and specific current incidents in cybersecurity and privacy.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8260",
    "alpha_code": "ITIS",
    "numeric_code": "8260",
    "title": "Quantum Computing",
    "description": "The fundamental concepts and algorithms of quantum mechanics, quantum computation, quantum information theory, and post quantum cryptography. Topics include: quantum mechanics, quantum states, quantum entanglement, quantum measurement, qubits, quantum computation, universal quantum gates, reversible computation, quantum algorithms, quantum Fourier transform, quantum search, quantum computers, quantum noise and quantum operations, quantum error-correction, and post-quantum cryptography.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8268",
    "alpha_code": "ITIS",
    "numeric_code": "8268",
    "title": "Wireless Network Security",
    "description": "Introduction to the state-of-art techniques in wireless security. Topics include: Secure and resilient data aggregation, Key pre-distribution and management, Security in group communication, Trust establishment and management, Denial-of-service attacks, Secure routing, Secure localization and information privacy, and more. The application environments cover mobile ad hoc networks, sensor networks, Internet of Things, Cyber Physical Systems, and Cellular Networks.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8270",
    "alpha_code": "ITIS",
    "numeric_code": "8270",
    "title": "BlockChain, Cryptocurrency, and Distributed Ledger Technologies",
    "description": "Provides an understanding of the fundamental concepts and technologies of distributed ledger technologies (DLT), blockchains, consensus techniques, cryptocurrency, and smart contracts. Topics include: blockchains, cryptocurrency, distributed ledger technologies, smart contract programming languages, and their applications.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8300",
    "alpha_code": "ITIS",
    "numeric_code": "8300",
    "title": "Human-Centered Design",
    "description": "Introduces and provides experience in concepts and methods for human-computer interaction, with an emphasis on methods for human-centered design and evaluation of user experiences with IT. Topics include: design principles, need finding, design prototypes, and evaluation of interaction designs to make them compatible with human capabilities and expectation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8318",
    "alpha_code": "ITIS",
    "numeric_code": "8318",
    "title": "Personalization and Recommender Systems",
    "description": "Introduction to the application of personalization and recommender systems techniques in information systems. Topics include: historical, individual and commercial perspectives; underlying approaches to content-based and collaborative recommendation techniques for building user models; acceptance issues; and casestudies drawn from research prototypes and commercially deployed systems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8320",
    "alpha_code": "ITIS",
    "numeric_code": "8320",
    "title": "Cloud Data Storage",
    "description": "The design and implementation of cloud storage and big data systems and the architecture and characteristics of components on which cloud storage systems are built. Topics include: storage device hardware, file systems, mirroring and RAID, array coding techniques, storage area networks (SAN), network-attached storage (NAS), cloud storage and big data, DB in clouds, relational storage models, key value stores and other No-SQL mechanisms, data consistency and availability in the cloud, cloud data privacy and security.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8322",
    "alpha_code": "ITIS",
    "numeric_code": "8322",
    "title": "Complex Adaptive Systems",
    "description": "Complex adaptive systems (CAS) are networked (agents/part interact with their neighbors and, occasionally, distant agents), nonlinear (the whole is greater than the sum of its parts), adaptive (the system learns to change with its environment), open (new resources are being introduced into the environment), dynamic (the change is a norm), emergent (new, unplanned features of the system get introduced through the interaction of its parts/agents), and self-organizing (the parts organize themselves into a hierarchy of subsystems of various complexity). Ant colonies, networks of neurons, the immune system, the Internet, social institutions, organization of cities, and the global economy are a few examples where the behavior of the whole is much more complex than the behavior of the parts. Covers these and similar topics in an interactive manner. Examples of our current research effort will be provided. Topics include: Self-organization; emergent properties; learning; agents; localization affect; adaptive systems; nonlinear behavior; chaos; complexity.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8326",
    "alpha_code": "ITIS",
    "numeric_code": "8326",
    "title": "Network Science",
    "description": "Network Science helps students design faster, more resilient communication networks; revise infrastructure systems such as electrical power grids, telecommunications networks, and airline routes; model market dynamics; understand synchronization in biological systems; and analyze social interactions among people. It examines the various kinds of networks (regular, random, small-world, influence, scale-free, and social) and applies network processes and behaviors to emergence, epidemics, synchrony, and risk. This course integrates concepts across computer science, biology, physics, social network analysis, economics, and marketing.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8328",
    "alpha_code": "ITIS",
    "numeric_code": "8328",
    "title": "Systems Dynamics",
    "description": "Introduction to systems thinking and the systems dynamics world view, tools for eliciting and mapping the structure and dynamics of complex systems, tools for modeling and simulation of complex systems, and procedures for testing and improving models. Helps students outline and evaluate dynamic relationships and factors that influence organizations' performance, market position, decision-making, and policy evaluations. Integrates concepts across information systems, computer science, business, engineering, economics, and social sciences. Based on 3-hour weekly lectures and hands-on project assignment.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8330",
    "alpha_code": "ITIS",
    "numeric_code": "8330",
    "title": "Malware Analysis",
    "description": "Introduction to the most important topics in malware analysis, including system security basics, malware concept/classification, attacks, static analysis, dynamic analysis, sandboxes, emulators, and virtual machine introspection. Students finish a series of hands-on labs in order to learn how to use common analysis tools to dissect real-world malware in a prebuilt environment. Students are also exposed to the challenges imposed by malware attempt to evade or thwart analysis.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8336",
    "alpha_code": "ITIS",
    "numeric_code": "8336",
    "title": "Software Engineering for AI-Enabled Systems",
    "description": "Bridges software engineering and AI development, focusing on key aspects such as understanding AI model requirements and system constraints. It emphasizes strategically planning AI component integration, including modern generative AI components such as LLMs, within AI-enabled systems. Topics cover the deployment of AI applications via APIs,connecting applications with tools and external resources, implementation of advanced architectural patterns such as Retrieval-Augmented Generation (RAG) for efficient factual grounding, and the design and deployment of multi-agent systems. The course also ensures responsible and reliable development using machine and deep learning techniques, emphasizing the role of software architecture and quality assurance in maintaining robust models beyond accuracy across various development stages while mitigating the effects of data drift. It also highlights the importance of explainability and interpretability, moving beyond the traditional \"black box\" view of AI models , and provides hands-on experience with debugging, design considerations, and thorough system-level testing. It requires a foundational understanding of machine learning and deep learning and intermediate programming skills.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8350",
    "alpha_code": "ITIS",
    "numeric_code": "8350",
    "title": "Rapid Prototyping with HCI Design Patterns",
    "description": "Designed to teach the Rapid Prototyping Design Patterns process. An active learning course designed to expose students to the many forms of rapid prototyping software and devices. The focus is on the use of common design patterns and how to represent them quickly and inexpensively for the purpose of allowing many rapid design iterations prior to the coding of solutions. This course can be considered a communication course where communication between designers and developers occurs through prototyped artifacts and accompanying documentation. Design patterns can be considered the vocabulary of interaction and interface design, and so learning this vocabulary is an important aspect of the course. Prototyping in this course spans all types of devices and platforms: desktop, mobile, web, tabletop, tablet, etc. The theory of rapid prototyping is covered in video lectures that are consumed as part of the student's preparation outside of class. Class time is devoted to hands-on practice of the various rapid prototyping methods. Assignments involve applying the techniques learned in class to a variety of problem spaces and platforms, and the peer-critique of other student's designs. Evaluation is based on both understanding of the theory and on the methodological skills gained, as demonstrated through the individual or paired assignments. Students are also expected to write a scholarly article that examines some aspect of prototyping as a part of the design process.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itis-8415",
    "alpha_code": "ITIS",
    "numeric_code": "8415",
    "title": "Cybersecurity Clinic",
    "description": "Provides students with hands-on, experiential learning through direct engagement with a local small business, non-profit, or government organization. Students will work in teams to provide cybersecurity risk assessments under the supervision of the instructor and coaches. Advanced students may also be asked to develop new policies or to provide technical assistance. This course simulates a real-world consulting environment, emphasizing professionalism, collaborative thinking, and communication skills to address the cybersecurity challenges faced by under-resourced organizations. Doctoral students who successfully complete the course are eligible to work as student assistants in subsequent semesters.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-1110",
    "alpha_code": "ITSC",
    "numeric_code": "1110",
    "title": "Introduction to Computer Science Principles",
    "description": "A broad-based introduction to key concepts and principles of computer science. Exploration of seven big ideas of computing: creativity, abstraction, data, algorithms, programming, the Internet, and impact of computing.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-1200",
    "alpha_code": "ITSC",
    "numeric_code": "1200",
    "title": "Freshman Seminar",
    "description": "An introductory course designed to engage students in the process of learning about the University, as well as the College of Computing and Informatics in order to prepare each individual to be a successful student, leader, and individual throughout their collegiate experience. The course lays a foundation of awareness, strategies and processes for successful transition into college. The development of learning skills, time management skills, leadership skills and other life skills necessary for college success are emphasized.",
    "credit_hours": 1
  },
  {
    "course_id": "c-101",
    "alpha_code": "ITSC",
    "numeric_code": "1212",
    "title": "Introduction to Computer Science I",
    "description": "Introduction to basic computer literacy, computational thinking and problem-solving using a high level programming language. Programming concepts will be introduced and applied, including: operators; data types; variables, constants, and literals; expressions; control structures and program flow; basic data structures such as arrays, lists, and maps; defining and using functions; file input/output. This is an introductory programming course for non-CS majors and the first course for students interested in pursuing a computer science major or related minor.",
    "credit_hours": 4
  },
  {
    "course_id": "c-102",
    "alpha_code": "ITSC",
    "numeric_code": "1213",
    "title": "Introduction to Computer Science II",
    "description": "Builds on introductory programming by emphasizing modular program design and the organization and processing of data. Students learn to structure programs into reusable components and work with linear data structures such as lists, arrays, stacks, queues, and dictionaries to store and manipulate information. The course introduces strategies for working with structured data, designing algorithms for searching and sorting, and reasoning about data organization. Through applied examples, students develop programs that transform, analyze, and interpret data while practicing systematic debugging, testing, and documentation.",
    "credit_hours": 4
  },
  {
    "course_id": "c-itsc-1501",
    "alpha_code": "ITSC",
    "numeric_code": "1501",
    "title": "Global Social Science: The Interconnected World of Technology",
    "description": "All Global Theme courses explore the central, unifying question of what it means to be a citizen of the world. Through the study of one or more different peoples, societies or cultures across the globe students will be able to better understand themselves as part of a complex, interconnected world. This course is a survey of global topics related to technology and digital citizenship. Issues covered will examine past, current, and future global technologies, recognizing fact from fiction online, using technology to engage in global change, being respectful of people with differing viewpoints, equity of access to resources, global digital laws, and digital literacy.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-1600",
    "alpha_code": "ITSC",
    "numeric_code": "1600",
    "title": "Computing Professionals",
    "description": "An introduction to becoming a computing professional. Students learn about setting goals, defining their dream career, becoming a part of the University, planning coursework, building network, managing time, and working in a team. Additionally, guest speakers and industry panels discuss and explain aspects of a professional career in IT-related fields. Throughout the course, students build a professional profile including their goals, values, dream career, student organizations, coding skills, communication skills, curriculum plan, professional network, a team TED talk, resume, and a 30-second elevator pitch.",
    "credit_hours": 2
  },
  {
    "course_id": "c-itsc-1660",
    "alpha_code": "ITSC",
    "numeric_code": "1660",
    "title": "Computing and Informatics Instructional Assistant Training Seminar",
    "description": "A seminar course designed for students wishing to become undergraduate Instructional Assistants (IAs) or those currently employed as Instructional Assistants within CCI. This course will teach students the core expectations of being an IA, time management skills, teaching and grading protocols, and how to navigate difficult situations that can arise in classrooms.",
    "credit_hours": 1
  },
  {
    "course_id": "c-103",
    "alpha_code": "ITSC",
    "numeric_code": "2175",
    "title": "Logic and Algorithms",
    "description": "A study of discreet mathematical concepts. Introduction to propositional calculus, predicate calculus, algorithms, logic functions, finite-state machines; and logic design.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-2181",
    "alpha_code": "ITSC",
    "numeric_code": "2181",
    "title": "Introduction to Computer Systems",
    "description": "Introduction to computer system abstractions reflected in programming languages, operating systems, architectures, and networks. Topics include: overview of computer and processor architecture, instruction set architecture and introduction to assembly language, C programming, system calls, processes and process memory layout, interfaces for memory allocation and file systems, file and directory management via the command line, network architecture and protocols (such as HTTP, MAC, IP, DNS).",
    "credit_hours": 4
  },
  {
    "course_id": "c-104",
    "alpha_code": "ITSC",
    "numeric_code": "2214",
    "title": "Data Structures and Algorithms",
    "description": "Deepens students' understanding of data organization and algorithmic thinking by focusing on non-linear data structures and the computational strategies used to process them. Using objects to model data elements and their relationships, students study trees, graphs, sets, and other hierarchical or interconnected data representations, and analyze how these structures support efficient algorithm design. Emphasis is placed on recursion, traversal techniques, searching and sorting algorithms, and performance analysis. The course also develops professional programming practices, including testing, specifications, version control, and collaborative workflows. Through individual and team-based projects, students learn to select and apply appropriate data structures, reason formally about program behavior, and design scalable, well-organized solutions relevant to computing, data analysis, and intelligent systems.",
    "credit_hours": 4
  },
  {
    "course_id": "c-itsc-2600",
    "alpha_code": "ITSC",
    "numeric_code": "2600",
    "title": "Computer Science Program, Identity, Career",
    "description": "Introduces the computer science program and develops a student's identity and career preparedness. Students learn about the program's progression and graduation requirements, discuss concentration choices, and make curriculum plans. The course stimulates professional identity building emphasizing ethical uses of technology, diversity, career paths, and research. Course outcomes emphasize an inclusive culture dedicated to student success and equity in the field of computing. This course is designed for internal and external transfer students, and is equivalent to the ITSC 1600 requirement for entering freshmen.",
    "credit_hours": 2
  },
  {
    "course_id": "c-itsc-2610",
    "alpha_code": "ITSC",
    "numeric_code": "2610",
    "title": "Computing Leadership Development",
    "description": "This is a service-learning seminar course for STARS, Student and Technology in Academia Research and Service. This seminar is designed to teach the STARS principles of technical excellence, leadership and service within the computing community. Topics are intended to enhance disciplinary knowledge and skills (computing technologies, research, careers) and to develop leadership skills by using computing knowledge and skills in service to society (service and civic engagement). Students participate in a leadership project throughout the term.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itsc-2700",
    "alpha_code": "ITSC",
    "numeric_code": "2700",
    "title": "Honors Seminar",
    "description": "Incorporates presentations from College of Computing and Informatics faculty, industry partners, and local entrepreneurs. Topics and course content varies each semester but will focus on helping students identify and refine their professional goals by providing a survey of modern computing professions.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itsc-2990",
    "alpha_code": "ITSC",
    "numeric_code": "2990",
    "title": "Undergraduate Research",
    "description": "Students will conduct a research project under the supervision of a faculty member, working to develop critical research skills and gain hands-on experience in the field of computing and informatics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-3146",
    "alpha_code": "ITSC",
    "numeric_code": "3146",
    "title": "Intro Oper Syst & Networking",
    "description": "Introduces the fundamentals of operating systems together with the basics of networking and communications. Topics include: processes, thread, scheduling, cache, memory management, file systems, interprocess communication, network architecture and protocols, HTTP, MAC, IP, TCP/UPD, and Internet routing.",
    "credit_hours": 3
  },
  {
    "course_id": "c-105",
    "alpha_code": "ITSC",
    "numeric_code": "3155",
    "title": "Software Engineering",
    "description": "An introduction to software engineering, which advances the study and application of engineering principles, methods, and techniques that can help us to improve the process of creating software as well as the resulting software products. The course covers fundamentals of software engineering, including: modern software process models; eliciting, specifying, and evaluating software system requirements; designing software systems to embody required quality attributes, including usability and security; an introduction to reusable software design solutions in the form of software architectural styles and design patterns; software system modeling, implementation, and deployment; and software quality assurance (measurement, inspection, testing). Project planning, working in teams, and using modern software development tools are also explored.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-3160",
    "alpha_code": "ITSC",
    "numeric_code": "3160",
    "title": "Database Design and Implementation",
    "description": "Logical and physical database organization, data models, design issues, and secondary storage considerations. Emphasis on actual participation in the design and implementation of databases. Multiple database technologies are discussed, such as relational (SQL), object oriented and non-relational (NoSQL) databases.",
    "credit_hours": 3
  },
  {
    "course_id": "c-106",
    "alpha_code": "ITSC",
    "numeric_code": "3181",
    "title": "Intro to Comp Architecture",
    "description": "Introduction to the fundamentals of computer architectures and their programmability using assembly and system programming. Topics include: logic design, processor architecture, memory hierarchies, assembly programming, C programming, process and thread parallelism.",
    "credit_hours": 4
  },
  {
    "course_id": "c-itsc-3500",
    "alpha_code": "ITSC",
    "numeric_code": "3500",
    "title": "CSCI Co-Op Educ Exp",
    "description": "This course is required of Co-op students during the semester they are working. Participating students pay a course registration fee for transcript notation. Assignments must be arranged and approved in advance. The Cooperative Education Program is only open to undergraduate students; graduate level students are encouraged to contact their academic departments to inquire about academic or industrial internship options for credit. For more information, contact the University Career Center.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-3590",
    "alpha_code": "ITSC",
    "numeric_code": "3590",
    "title": "Info Tech Co-Op",
    "description": "No course description is available.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-3610",
    "alpha_code": "ITSC",
    "numeric_code": "3610",
    "title": "Computing Leaders Seminar",
    "description": "A service-learning seminar course. Seminar topics are intended to enhance disciplinary knowledge and skills (computing technologies, research, careers) and to develop leadership skills by using computing knowledge and skills in service to society (service and civic engagement). Emphasis placed on the basic concepts of leadership theory and its application within the computing discipline on an individual, group, and societal level. Students participate in team-based computing service-learning projects in the community. Student performance evaluation considers individual homework assignments, participation in team projects, class participation, and feedback from those served.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-3688",
    "alpha_code": "ITSC",
    "numeric_code": "3688",
    "title": "Computing and AI: Ethics, Society & Communication",
    "description": "Exploration of the profound shifts in ethics, social structure, and human communication through a computing lens. Students will investigate urgent questions regarding the impact of computing and AI technology within societies and learn to navigate today's digital landscape.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-3695",
    "alpha_code": "ITSC",
    "numeric_code": "3695",
    "title": "Computer Science Cooperative Education Seminar",
    "description": "Required of Co-op students immediately following each work assignment for presentation of reports on work done the prior semester.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itsc-3790",
    "alpha_code": "ITSC",
    "numeric_code": "3790",
    "title": "Honors Research",
    "description": "College of Computing and Informatics honors students will be introduced to research methodologies and will conduct a research project under the supervision of a faculty member, working to develop critical research skills and gain hands-on experience in the dynamic field of computing and informatics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-3990",
    "alpha_code": "ITSC",
    "numeric_code": "3990",
    "title": "Undergraduate Research",
    "description": "Students will conduct a research project under the supervision of a faculty member, working to develop critical research skills and gain hands-on experience in the field of computing and informatics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-4155",
    "alpha_code": "ITSC",
    "numeric_code": "4155",
    "title": "Software Development Projects",
    "description": "Advanced software engineering concepts. Explores the entire software development process, emphasizing requirements engineering, design, implementation, test, deployment, and evolution. Advanced topics in software engineering, such as object-oriented modeling, software architecture, architectural styles, design patterns, middleware frameworks, and programming paradigms. Students apply these concepts, along with concepts from introductory programming courses, data structures and algorithms courses, and introductory software engineering courses, to a team software development project that results in an executable software system prototype.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-4681",
    "alpha_code": "ITSC",
    "numeric_code": "4681",
    "title": "Senior Design I",
    "description": "A group project in the teaching, theory, or application of computer science under the direction of a faculty member. A group of no more than 5 students is formed by the supervising faculty member, to meet the needs of the project. Projects must be approved by the department before they can be initiated.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-4682",
    "alpha_code": "ITSC",
    "numeric_code": "4682",
    "title": "Design II",
    "description": "A continuation of ITSC 4681.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-4750",
    "alpha_code": "ITSC",
    "numeric_code": "4750",
    "title": "Honors Thesis",
    "description": "The Honors Thesis is an individualized experience that is developed by each student under the supervision of a faculty member (the honors project advisor). An independent thesis project combines a research agenda with appropriate exploratory practices. In keeping with the nature of the disciplines of the College of Computing and Informatics, the final product of these theses may vary to include (but not be limited to) a written document, an app, or a system. In all cases, written documentation of the research performed and, if applicable, the development process leading to a prototype system, is required for the purposes of evaluation.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-4850",
    "alpha_code": "ITSC",
    "numeric_code": "4850",
    "title": "Senior Project I",
    "description": "An individual project in the teaching, theory, or application of computer science under the direction of a faculty member. Projects must be approved by the department before they can be initiated.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-4851",
    "alpha_code": "ITSC",
    "numeric_code": "4851",
    "title": "Senior Project II",
    "description": "A continuation of ITSC 4850.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-4990",
    "alpha_code": "ITSC",
    "numeric_code": "4990",
    "title": "Undergraduate Research",
    "description": "Undergraduate research as part of a joint undergraduate/graduate research project using existing research laboratory facilities and materials.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-4991",
    "alpha_code": "ITSC",
    "numeric_code": "4991",
    "title": "Undergraduate Thesis",
    "description": "Students explore a subject in computer science chosen for thesis research and present a written thesis to their thesis committee consisting of the thesis advisor and at least two other faculty members.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-5113",
    "alpha_code": "ITSC",
    "numeric_code": "5113",
    "title": "Mathematical Foundations for Computing",
    "description": "Emphasis is placed on conceptual understanding through hands-on computational implementation of algorithms. Students will engage with practical coding exercises to reinforce mathematical principles and develop problem-solving skills applicable to real-world challenges. By the end of the course, participants will be equipped with the mathematical tools necessary to confidently pursue advanced coursework in areas such as machine learning, data science, computer vision, and algorithms.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-6111",
    "alpha_code": "ITSC",
    "numeric_code": "6111",
    "title": "Foundations of Programming",
    "description": "Introduction to computational thinking and problem-solving using Python. This course will teach concepts such as variables, data types, expressions, control structures, functions, file input and /output, arrays, and introduction to data structures. This course is designed to teach programming fundamentals to students without a computational background.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-8110",
    "alpha_code": "ITSC",
    "numeric_code": "8110",
    "title": "Introduction to Computing and Information Systems Research",
    "description": "Computing and Information Systems has a wide range of research areas encompassing the fields of Business Information Systems, Bioinformatics, Computer Science, and Software and Information Systems. This seminar is intended to give Ph.D. in Computing and Information Systems students a sound understanding of the different research areas in Information Technology. The seminar is to be taken during the first year of studies and is intended to be the gateway to the fields within Information Technology and will enable students to select the fields matching their interests early in their studies. Through attending weekly indepth research presentations from faculty in all participating units in the Ph.D. in Computing and Information Systems program and conducting literature surveys in areas of interest, students are expected to gain the knowledge they need to identify the areas of interest for themselves.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-8665",
    "alpha_code": "ITSC",
    "numeric_code": "8665",
    "title": "Graduate Teaching Seminar",
    "description": "Preparation for an academic teaching career, by examining communication and teaching techniques in the field of Computer Science. Aims to help students develop pedagogical skills, learn about relevant research in computer science education, and practice teaching strategies in a supportive environment while benefitting from peer feedback.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itsc-8699",
    "alpha_code": "ITSC",
    "numeric_code": "8699",
    "title": "Seminar",
    "description": "Exposes students to current research in Computing and Information Systems through attending weekly research presentations by other students, CIS faculty, and invited speakers. Each student is expected to give at least one presentation for the Graduate Research Seminar before graduation. Students must sign up for and receive credit for the Graduate Research Seminar every semester that they are in the Ph.D. in Computing and Information Systems program until they are admitted to Ph.D. candidacy (i.e., after the students have successfully defended the dissertation proposal).",
    "credit_hours": 1
  },
  {
    "course_id": "c-itsc-8880",
    "alpha_code": "ITSC",
    "numeric_code": "8880",
    "title": "Individual Study",
    "description": "With the direction of a faculty member, students plan and implement appropriate objectives and learning activities to develop specific areas of expertise through research, reading, and individual projects.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itsc-8990",
    "alpha_code": "ITSC",
    "numeric_code": "8990",
    "title": "Pre-dissertation Research",
    "description": "Students conduct research in information technology under the direction of one or more CIS faculty. A major goal of this course is to prepare the student for the Qualifying Examination.",
    "credit_hours": 1
  },
  {
    "course_id": "c-itsc-8991",
    "alpha_code": "ITSC",
    "numeric_code": "8991",
    "title": "Doctoral Dissertation Research",
    "description": "Individual investigation culminating in the preparation and presentation of a doctoral dissertation.",
    "credit_hours": 1
  },
  {
    "course_id": "c-math-1100",
    "alpha_code": "MATH",
    "numeric_code": "1100",
    "title": "College Algebra",
    "description": "The basic mathematics course about the fundamental concepts of algebra for undergraduates whose majors require College Algebra, Pre-Calculus, or Calculus. Topics include: polynomial, exponential, and logarithmic functions and their graphs. Students who have already received credit for MATH 1103 or higher with grade of C or above may not receive credit for taking MATH 1100 or MATH 1101 .",
    "credit_hours": 3
  },
  {
    "course_id": "c-math-1101",
    "alpha_code": "MATH",
    "numeric_code": "1101",
    "title": "College Algebra with Workshop",
    "description": "Explores topics that are necessary for success in Pre-Calculus or Calculus courses. Topics include:",
    "credit_hours": 4
  },
  {
    "course_id": "c-math-1103",
    "alpha_code": "MATH",
    "numeric_code": "1103",
    "title": "Precalculus Mathematics for Science and Engineering",
    "description": "Intended for students who plan to take MATH 1241 . Review of polynomial and rational functions, properties of functions, composite, and inverse functions. The study of polynomial and rational inequalities, reciprocal functions, trigonometric functions and their graphs, identities and equations, the law of sines and cosines. A brief introduction of limits of functions through their graphs. Students who have already received credit for MATH 1121 or higher with grade of C or above will not receive credit for taking MATH 1103.",
    "credit_hours": 3
  },
  {
    "course_id": "c-math-1120",
    "alpha_code": "MATH",
    "numeric_code": "1120",
    "title": "Calculus",
    "description": "Intended for students majoring in fields other than engineering, mathematics or science. Elements of differential and integral calculus for polynomial, rational, exponential, logarithmic functions, with applications to business and the social and life sciences. Students who have already received credit for MATH 1121 or higher will not receive credit for taking MATH 1120.",
    "credit_hours": 3
  },
  {
    "course_id": "c-math-1165",
    "alpha_code": "MATH",
    "numeric_code": "1165",
    "title": "MATH 1165",
    "description": null,
    "credit_hours": 3
  },
  {
    "course_id": "c-110",
    "alpha_code": "MATH",
    "numeric_code": "1241",
    "title": "Calculus I",
    "description": "Designed for students majoring in Mathematics, Science, or Engineering. Elementary functions, derivatives and their applications, introduction to definite integrals.",
    "credit_hours": 3
  },
  {
    "course_id": "c-111",
    "alpha_code": "MATH",
    "numeric_code": "1242",
    "title": "Calculus II",
    "description": "Methods for evaluating definite integrals, applications of integration, improper integrals, infinite series, Taylor series, power series, and introduction to differential equations.",
    "credit_hours": 3
  },
  {
    "course_id": "c-math-2112",
    "alpha_code": "MATH",
    "numeric_code": "2112",
    "title": "Mathematics for Computer Science",
    "description": "An overview of linear algebra and probability topics for computer science. Systems of linear equations, vector and matrix operations, eigenvalues and eigenvectors, orthogonality, introduction to probability of events, discrete and continuous random variables and their distributions, and hypothesis testing. This course emphasizes the understanding of concepts through computational implementation of algorithms. May not be taken for credit if credit has been received for both MATH 2164 and STAT 2122 .",
    "credit_hours": 3
  },
  {
    "course_id": "c-math-2164",
    "alpha_code": "MATH",
    "numeric_code": "2164",
    "title": "Matrices & Linear Algebra",
    "description": "Matrix algebra, systems of linear equations, vector spaces, linear transformations, determinants, inner products, eigenvalues.",
    "credit_hours": 3
  },
  {
    "course_id": "c-psyc-1101",
    "alpha_code": "PSYC",
    "numeric_code": "1101",
    "title": "General Psychology",
    "description": "A survey of the field including such topics as learning, emotions, motivation, personality, psychological testing, and abnormal behavior. Emphasis on psychology as a behavioral science. May be taken with or without the lab; however, concurrent enrollment with PSYC 1101L is strongly encouraged. A grade of C or above must be earned within two attempts to declare or continue with a psychology major.",
    "credit_hours": 3
  },
  {
    "course_id": "c-stat-1220",
    "alpha_code": "STAT",
    "numeric_code": "1220",
    "title": "Elements of Stat I (BUSN)",
    "description": "Non-calculus based introduction to data summarization, discrete and continuous random variables (e.g., binomial, normal), sampling, central limit theorem, estimation, testing hypotheses, and linear regression. Applications of theory will be drawn from areas related to business. May not be taken for credit if credit has been received for STAT 1221 or STAT 1222 .",
    "credit_hours": 3
  },
  {
    "course_id": "c-stat-1221",
    "alpha_code": "STAT",
    "numeric_code": "1221",
    "title": "Elements of Stat I (BIOL)",
    "description": "Same topics as STAT 1220 with special emphasis on applications to the life sciences. Students who have already received credit for STAT 1220 or STAT 1222 will not receive credit for taking STAT 1221.",
    "credit_hours": 3
  },
  {
    "course_id": "c-stat-1222",
    "alpha_code": "STAT",
    "numeric_code": "1222",
    "title": "Intro to Statistics",
    "description": "A non-calculus based course in statistics with special emphasis on applications to the social and behavioral sciences. Topics include: data summarization, discrete and continuous random variables (e.g. binomial, normal), sampling, central limit theorem, estimation, testing hypotheses.May not be taken for credit and for a grade if credit has been received for STAT 1220 or STAT 1221 .",
    "credit_hours": 3
  },
  {
    "course_id": "c-112",
    "alpha_code": "STAT",
    "numeric_code": "2122",
    "title": "Intro to Prob & Stat",
    "description": "A study of probability models, discrete and continuous random variables, inference about Bernoulli probability, inference about population mean, inference about population variance, the maximum likelihood principle, the minimax principle, Bayes procedures, and linear models.",
    "credit_hours": 3
  },
  {
    "course_id": "c-stat-2223",
    "alpha_code": "STAT",
    "numeric_code": "2223",
    "title": "Elements of Statistics II",
    "description": "Topics include: contingency analysis, design of experiments, more on simple linear regression, and multiple regression. Computers are used to solve some of the problems.",
    "credit_hours": 3
  },
  {
    "course_id": "c-binf-1101",
    "alpha_code": "BINF",
    "numeric_code": "1101",
    "title": "Introduction to Bioinformatics and Genomics",
    "description": "Introduction to the genomics perspective in the life sciences, combining a general introduction to genomic technologies and the bioinformatics methods used to analyze genome-scale data with a presentation of real world scientific problems where these technologies are having an impact. The lab component provides hands-on experience with biological sequence and structure databases, using small-scale projects to introduce students to the world of bioinformatics research.",
    "credit_hours": 4
  },
  {
    "course_id": "c-binf-2111",
    "alpha_code": "BINF",
    "numeric_code": "2111",
    "title": "Introduction to Bioinformatics Computing",
    "description": "Introduction of fundamentals of programming for bioinformatics (sometimes called “scripting”) using current programming languages and paradigms. Introduces both the language and the use of the language within a Unix environment, demonstrating how interpreted languages serve both as a useful tool for writing and testing programs interactively and as a powerful data analysis and processing tool for bioinformatics. Hands-on computing labs in which students learn bioinformatics computing and programming are also included.",
    "credit_hours": 4
  },
  {
    "course_id": "c-binf-3101",
    "alpha_code": "BINF",
    "numeric_code": "3101",
    "title": "Sequence Analysis",
    "description": "The purpose, application, and biological significance of bioinformatics methods that identify sequence similarity, methods that rely on sequence similarity to produce models of biological processes and systems, as well as methods that use sequence characteristics to predict functional features in genomic sequence data.",
    "credit_hours": 3
  },
  {
    "course_id": "c-binf-3121",
    "alpha_code": "BINF",
    "numeric_code": "3121",
    "title": "Statistics for Bioinformatics",
    "description": "Concepts from probability, stochastic processes, information theory, and other statistical methods are introduced and illustrated by examples from molecular biology, genomics and population genetics while exploring the use of the R and Bioconductor software for biostatistical analysis.",
    "credit_hours": 3
  },
  {
    "course_id": "c-binf-3131",
    "alpha_code": "BINF",
    "numeric_code": "3131",
    "title": "Bioinformatics Algorithms",
    "description": "Introduction to common algorithms and data structures for bioinformatics problems. Focuses on teaching students how to formulate a biological problem as a computational problem, and then solving it using efficient algorithms. Intended for students who have programming skills and basic molecular biology knowledge.",
    "credit_hours": 4
  },
  {
    "course_id": "c-binf-3201",
    "alpha_code": "BINF",
    "numeric_code": "3201",
    "title": "Genomic Methods",
    "description": "Lecture topics introduce students to core concepts in genomics that allow bench scientists to acquire large datasets in a high-throughput manner as well as address the computational methods used to analyze these data resources. Labs are intended to give students hands-on experience in setting up and performing experiments with an emphasis on nucleic acid and protein profiling, understanding and troubleshooting published protocols, and interpreting the data using computational tools.",
    "credit_hours": 4
  },
  {
    "course_id": "c-binf-4171",
    "alpha_code": "BINF",
    "numeric_code": "4171",
    "title": "Business of Biotechnology",
    "description": "Introduces students to the field of biotechnology and how biotech businesses are created and managed. The students should be able to define biotechnology and understand the difference between a biotech company and a pharmaceutical company. Additional concepts covered will include platform technology, biotechnology’s history, biotechnology products and development processes, current technologies used by biotech companies today, biotechnology business fundamentals, research and development within biotech companies, exit strategies, and careers in the biotech field.",
    "credit_hours": 3
  },
  {
    "course_id": "c-binf-4191",
    "alpha_code": "BINF",
    "numeric_code": "4191",
    "title": "Life Sciences and the Law",
    "description": "Law and regulations permeate our daily lives, and nowhere is this truer than in areas of life sciences. This course explores what the law is, how our current laws developed, and factors currently affecting the evolution of the law. It provides a general overview of U.S. law, including constitutional law, criminal law, contract law, tort law, property law (especially intellectual property law), business law (especially legal aspects of forming a new company), and administrative law. It then focuses on specific aspects of the law affecting the life sciences, such as ownership of tissues and organisms, regulation of drugs and medical devices, regulation of research in the life sciences, the history and regulation of medicine, the economics and various types of health care delivery, and food production.",
    "credit_hours": 3
  },
  {
    "course_id": "c-binf-4211",
    "alpha_code": "BINF",
    "numeric_code": "4211",
    "title": "Applied Data Mining for Bioinformatics",
    "description": "Concepts and techniques of evaluating bioinformatics data. The objective of this course is to provide students with a working knowledge of data sources, current tools and methodologies used for bioinformatics research though a variety of hands-on data analysis activities.",
    "credit_hours": 4
  },
  {
    "course_id": "c-binf-4600",
    "alpha_code": "BINF",
    "numeric_code": "4600",
    "title": "Bioinformatics and Genomics Seminar",
    "description": "A senior level seminar course designed to introduce students to the research being conducted in both the Department of Bioinformatics and Genomics at UNC Charlotte, as well as through invited speakers from other universities.",
    "credit_hours": 1
  },
  {
    "course_id": "c-binf-4650",
    "alpha_code": "BINF",
    "numeric_code": "4650",
    "title": "Senior Project",
    "description": "An individual or group project in the teaching, theory, or application of bioinformatics, genomics, or computational biology under the direction of a faculty member. Projects must be approved by the department before they can be initiated.",
    "credit_hours": 1
  },
  {
    "course_id": "c-binf-4900",
    "alpha_code": "BINF",
    "numeric_code": "4900",
    "title": "Principles of Team Science",
    "description": "Introduction of appropriate project design, implementation, and management skills needed to function as a small team solving typical problems in bioinformatics and genomics. Students are given realistic problems and are required to develop specifications, deliverables, timelines, and costs. Under faculty supervision, the group assigns roles, responsibilities, and deadlines in order to complete the project and then execute the project. At the end of the course, the group produces a written document with deliverables and makes a formal presentation of the project.",
    "credit_hours": 3
  },
  {
    "course_id": "c-biol-2120",
    "alpha_code": "BIOL",
    "numeric_code": "2120",
    "title": "General Biology I",
    "description": "Origin and early evolution of life, basic principles of chemistry, cell biology, and genetics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-biol-2120l",
    "alpha_code": "BIOL",
    "numeric_code": "2120L",
    "title": "General Biology I Laboratory",
    "description": "The accompanying laboratory to BIOL 2120 . Experimental scientific inquiry into the concepts addressed in General Biology I. Three contact hours.",
    "credit_hours": 1
  },
  {
    "course_id": "c-biol-2130",
    "alpha_code": "BIOL",
    "numeric_code": "2130",
    "title": "General Biology II",
    "description": "Ecology, evolution, biodiversity, plant and animal structure and function.",
    "credit_hours": 3
  },
  {
    "course_id": "c-biol-2130l",
    "alpha_code": "BIOL",
    "numeric_code": "2130L",
    "title": "General Biology II Laboratory",
    "description": "The accompanying laboratory to BIOL 2130 . Experimental scientific inquiry into the concepts addressed in General Biology II. Three contact hours.",
    "credit_hours": 1
  },
  {
    "course_id": "c-biol-3111",
    "alpha_code": "BIOL",
    "numeric_code": "3111",
    "title": "Cell Biology",
    "description": "Structure and function of cells. Biomolecular structures and their interactions including membranes, proteins and nucleic acids.",
    "credit_hours": 3
  },
  {
    "course_id": "c-biol-3166",
    "alpha_code": "BIOL",
    "numeric_code": "3166",
    "title": "Genetics",
    "description": "Basic concepts of heredity; principles of classical, molecular, and population genetics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-chem-1251",
    "alpha_code": "CHEM",
    "numeric_code": "1251",
    "title": "General Chemistry I",
    "description": "A principles-oriented course for science and engineering majors. Fundamental principles and laws of chemistry; the relationship of atomic structure to physical and chemical properties of the elements. Topics include: measurements, chemical nomenclature, reactions and stoichiometry, thermochemistry, atomic structure, periodicity, bonding, and molecular structure. Three lecture hours and one Problem Session hour per week. Students may attempt CHEM 1251 a total of three times. Withdrawing from the course after the Add/Drop deadline constitutes an attempt as does receiving any letter grade. Students who have received credit for CHEM 1251 may not enroll in CHEM 1111 or CHEM 1111L . Students who have received credit for CHEM 1251 with a grade of C or above may not enroll in CHEM 1200 .",
    "credit_hours": 3
  },
  {
    "course_id": "c-chem-1251l",
    "alpha_code": "CHEM",
    "numeric_code": "1251L",
    "title": "General Chemistry I Laboratory",
    "description": "Experimental investigations involving the fundamental principles and laws of chemistry. Students may attempt CHEM 1251L a total of three times. Withdrawing from the course after the Add/Drop deadline constitutes an attempt as does receiving any letter grade. Students who have received credit for CHEM 1251L may not enroll in CHEM 1111L . Three contact hours.",
    "credit_hours": 1
  },
  {
    "course_id": "c-chem-1252",
    "alpha_code": "CHEM",
    "numeric_code": "1252",
    "title": "General Chemistry II",
    "description": "Continuation of CHEM 1251 . Topics include: gas laws, liquids and solids, solutions, chemical kinetics, chemical equilibrium, thermodynamics, and electrochemistry. Three lecture hours and one Problem Session hour per week. Students may attempt CHEM 1252 a total of three times. Withdrawing from the course after the Add/Drop deadline constitutes an attempt as does receiving any letter grade.",
    "credit_hours": 3
  },
  {
    "course_id": "c-chem-1252l",
    "alpha_code": "CHEM",
    "numeric_code": "1252L",
    "title": "General Chemistry II Laboratory",
    "description": "Continuation of CHEM 1251L . Students may attempt CHEM 1252L a total of three times. Withdrawing from the course after the Add/Drop deadline constitutes an attempt as does receiving any letter grade. Three contact hours.",
    "credit_hours": 1
  },
  {
    "course_id": "c-chem-2131",
    "alpha_code": "CHEM",
    "numeric_code": "2131",
    "title": "Organic Chemistry I",
    "description": "Descriptive principles and techniques of organic chemistry and their applications to reactions of aliphatic and aromatic compounds and natural products. Students may attempt CHEM 2131 a total of three times. Withdrawing from the course after the Add/Drop deadline constitutes an attempt as does receiving any letter grade.",
    "credit_hours": 3
  },
  {
    "course_id": "c-chem-2131l",
    "alpha_code": "CHEM",
    "numeric_code": "2131L",
    "title": "Organic Chemistry I Laboratory",
    "description": "Laboratory investigations into the physical and chemical properties of organic compounds. Students may attempt CHEM 2131L a total of three times. Withdrawing from the course after the Add/Drop deadline constitutes an attempt as does receiving any letter grade. Three contact hours.",
    "credit_hours": 1
  },
  {
    "course_id": "c-chem-2132",
    "alpha_code": "CHEM",
    "numeric_code": "2132",
    "title": "Organic Chemistry II",
    "description": "Continuation of CHEM 2131 . Students may attempt CHEM 2132 a total of three times. Withdrawing from the course after the Add/Drop deadline constitutes an attempt as does receiving any letter grade.< Three lecture hours and one Problem Session hour per week./p>",
    "credit_hours": 3
  },
  {
    "course_id": "c-chem-2132l",
    "alpha_code": "CHEM",
    "numeric_code": "2132L",
    "title": "Organic Chemistry II Laboratory",
    "description": "Continuation of CHEM 2131L . Students may attempt CHEM 2132L a total of three times. Withdrawing from the course after the Add/Drop deadline constitutes an attempt as does receiving any letter grade. Three contact hours.",
    "credit_hours": 1
  },
  {
    "course_id": "c-chem-4165",
    "alpha_code": "CHEM",
    "numeric_code": "4165",
    "title": "Principles of Biochemistry I",
    "description": "A study of the structures, properties, and functions of biological molecules, bioenergetics of biological reactions, and enzyme catalysis, with particular emphasis on the underlying chemical principles, including thermodynamics and kinetics.",
    "credit_hours": 3
  },
  {
    "course_id": "c-hcai-1100",
    "alpha_code": "HCAI",
    "numeric_code": "1100",
    "title": "AI Fundamentals and Literacy for All",
    "description": "Builds essential AI literacy by teaching students to critically evaluate, communicate, and collaborate effectively with AI technologies across personal, academic, and professional contexts. Students will explore fundamental concepts of artificial intelligence, focusing on how to interact with Generative AI tools through responsible use practices. The curriculum emphasizes the analysis of critical socio-technical issues, including privacy, algorithmic bias, data security, and the impact of automation on society. Ultimately, participants will be equipped to critically evaluate the advantages and limitations of applying AI systems within diverse interdisciplinary environments.",
    "credit_hours": 3
  },
  {
    "course_id": "c-itai-3155",
    "alpha_code": "ITAI",
    "numeric_code": "3155",
    "title": "Artificial Intelligence Systems Projects",
    "description": "Students will apply artificial intelligence (AI) concepts and techniques to real-world problems through projects. The course emphasizes the use of AI, in particular, generative models, across all phases of the software development lifecycle. Students will learn how to integrate AI tools to support requirements analysis, design, coding, testing, documentation, and maintenance, with particular emphasis on prompt engineering and the practical evaluation of AI-assisted development workflows. Working in teams, students will deploy modern AI techniques to build AI-driven software prototypes.",
    "credit_hours": 3
  },
  {
    "course_id": "c-math-2165",
    "alpha_code": "MATH",
    "numeric_code": "2165",
    "title": "Introduction to Discrete Structures",
    "description": "Propositions and truth tables, sets, permutations and combinations, relations and functions, lattices, and trees.",
    "credit_hours": 3
  },
  {
    "course_id": "c-phys-1101",
    "alpha_code": "PHYS",
    "numeric_code": "1101",
    "title": "Introductory Physics I",
    "description": "First semester of a two semester algebra-based introductory sequence in physics. Introduction to the fundamental principles of natural phenomena. Topics include: kinematics and dynamics of particles, momentum, work, energy, conservation laws, and mechanics of rigid bodies. Knowledge of basic algebra and trigonometry is needed.",
    "credit_hours": 3
  },
  {
    "course_id": "c-phys-1101l",
    "alpha_code": "PHYS",
    "numeric_code": "1101L",
    "title": "Introductory Physics I Laboratory",
    "description": "Laboratory investigations illustrating experimental techniques and fundamental principles of natural phenomena. Three laboratory hours each week. If a student has completed PHYS 2101L with grade of C or above in a previous semester, the student is exempted from taking PHYS 1101L. Three contact hours.",
    "credit_hours": 1
  },
  {
    "course_id": "c-phys-1102",
    "alpha_code": "PHYS",
    "numeric_code": "1102",
    "title": "Introductory Physics II",
    "description": "Second semester of the algebra-based introductory sequence in physics. An introduction to topics in electromagnetism, optics, and nuclear physics. A knowledge of basic algebra and trigonometry is needed for this course.",
    "credit_hours": 3
  },
  {
    "course_id": "c-phys-1102l",
    "alpha_code": "PHYS",
    "numeric_code": "1102L",
    "title": "Introductory Physics II Laboratory",
    "description": "A continuation of PHYS 1101L . If a student has completed PHYS 2102L with grade of C or above in a previous semester, the student is exempted from taking PHYS 1102L. Three laboratory hours each week. Three contact hours.",
    "credit_hours": 1
  },
  {
    "course_id": "c-phys-2101",
    "alpha_code": "PHYS",
    "numeric_code": "2101",
    "title": "Physics for Science and Engineering I",
    "description": "First semester of a two-semester calculus-based introductory sequence in general physics. Topics include: kinematics and dynamics of particles, momentum, work, energy, conservation laws, simple harmonic motion, and mechanics of rigid bodies.",
    "credit_hours": 3
  },
  {
    "course_id": "c-phys-2101l",
    "alpha_code": "PHYS",
    "numeric_code": "2101L",
    "title": "Physics for Science and Engineering I Laboratory",
    "description": "Experiments selected from motion on an inclined plane, circular motion, momentum and energy in collisions, torques, and conservation laws. Use of the computer for organizing, graphing and analyzing data. If a student has completed PHYS 1101L with grade of C or above in a previous semester, the student is exempted from taking PHYS 2101L. Two laboratory hours each week. Three contact hours.",
    "credit_hours": 1
  },
  {
    "course_id": "c-phys-2102",
    "alpha_code": "PHYS",
    "numeric_code": "2102",
    "title": "Physics for Science and Engineering II",
    "description": "Second semester of the calculus-based introductory sequence in general physics. Topics include: electric charge, electric fields, and magnetic fields.",
    "credit_hours": 3
  },
  {
    "course_id": "c-phys-2102l",
    "alpha_code": "PHYS",
    "numeric_code": "2102L",
    "title": "Physics for Science and Engineering II Laboratory",
    "description": "A continuation of PHYS 2101L . Experiments selected from series and parallel circuits, RC circuits, EMF and terminal potential difference, electromagnets, and magnetic induction. If a student has completed PHYS 1102L with grade of C or above in a previous semester, the student is exempted from taking PHYS 2102L. Two laboratory hours each week. Three contact hours.",
    "credit_hours": 1
  }
];

export const mockPrerequisites: MockPrerequisite[] = [
  {
    "course_id": "c-102",
    "required_course_id": "c-101"
  },
  {
    "course_id": "c-102",
    "required_course_id": "c-110"
  },
  {
    "course_id": "c-103",
    "required_course_id": "c-101"
  },
  {
    "course_id": "c-103",
    "required_course_id": "c-110"
  },
  {
    "course_id": "c-104",
    "required_course_id": "c-102"
  },
  {
    "course_id": "c-105",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-106",
    "required_course_id": "c-102"
  },
  {
    "course_id": "c-106",
    "required_course_id": "c-103"
  },
  {
    "course_id": "c-itis-3135",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itis-3310",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-109",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-111",
    "required_course_id": "c-110"
  },
  {
    "course_id": "c-112",
    "required_course_id": "c-111"
  },
  {
    "course_id": "c-114",
    "required_course_id": "c-itcs-3156"
  },
  {
    "course_id": "c-itcs-1101",
    "required_course_id": "c-110"
  },
  {
    "course_id": "c-itcs-1712",
    "required_course_id": "c-110"
  },
  {
    "course_id": "c-itcs-2215",
    "required_course_id": "c-103"
  },
  {
    "course_id": "c-itcs-2215",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-2215",
    "required_course_id": "c-110"
  },
  {
    "course_id": "c-itcs-2301",
    "required_course_id": "c-itcs-1301"
  },
  {
    "course_id": "c-itcs-3112",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-3120",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-3120",
    "required_course_id": "c-math-2164"
  },
  {
    "course_id": "c-itcs-3134",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-3134",
    "required_course_id": "c-111"
  },
  {
    "course_id": "c-itcs-3134",
    "required_course_id": "c-math-2164"
  },
  {
    "course_id": "c-itcs-3143",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-3152",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-3153",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-3153",
    "required_course_id": "c-112"
  },
  {
    "course_id": "c-itcs-3153",
    "required_course_id": "c-math-2164"
  },
  {
    "course_id": "c-itcs-3156",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-3156",
    "required_course_id": "c-112"
  },
  {
    "course_id": "c-itcs-3156",
    "required_course_id": "c-math-2164"
  },
  {
    "course_id": "c-itcs-3162",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-3166",
    "required_course_id": "c-102"
  },
  {
    "course_id": "c-itcs-3190",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-3211",
    "required_course_id": "c-itsc-3610"
  },
  {
    "course_id": "c-itcs-3212",
    "required_course_id": "c-itsc-3610"
  },
  {
    "course_id": "c-itcs-3216",
    "required_course_id": "c-psyc-1101"
  },
  {
    "course_id": "c-itcs-4101",
    "required_course_id": "c-itcs-3156"
  },
  {
    "course_id": "c-itcs-4102",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-4114",
    "required_course_id": "c-103"
  },
  {
    "course_id": "c-itcs-4114",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-4121",
    "required_course_id": "c-102"
  },
  {
    "course_id": "c-itcs-4122",
    "required_course_id": "c-112"
  },
  {
    "course_id": "c-itcs-4123",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-4124",
    "required_course_id": "c-itcs-3120"
  },
  {
    "course_id": "c-itcs-4125",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-4141",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-4141",
    "required_course_id": "c-itsc-2181"
  },
  {
    "course_id": "c-itcs-4145",
    "required_course_id": "c-itsc-3146"
  },
  {
    "course_id": "c-itcs-4150",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-4150",
    "required_course_id": "c-math-2164"
  },
  {
    "course_id": "c-itcs-4151",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-4151",
    "required_course_id": "c-math-2164"
  },
  {
    "course_id": "c-itcs-4158",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-4158",
    "required_course_id": "c-math-2164"
  },
  {
    "course_id": "c-itcs-4165",
    "required_course_id": "c-105"
  },
  {
    "course_id": "c-itcs-4180",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-4182",
    "required_course_id": "c-itcs-4145"
  },
  {
    "course_id": "c-itcs-4230",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itcs-4231",
    "required_course_id": "c-itcs-4230"
  },
  {
    "course_id": "c-itcs-4232",
    "required_course_id": "c-105"
  },
  {
    "course_id": "c-itcs-4232",
    "required_course_id": "c-itcs-4231"
  },
  {
    "course_id": "c-itcs-4235",
    "required_course_id": "c-itcs-4120"
  },
  {
    "course_id": "c-itcs-4236",
    "required_course_id": "c-itcs-3153"
  },
  {
    "course_id": "c-itcs-5231",
    "required_course_id": "c-itcs-5230"
  },
  {
    "course_id": "c-itcs-5232",
    "required_course_id": "c-itcs-5120"
  },
  {
    "course_id": "c-itcs-5232",
    "required_course_id": "c-itcs-5231"
  },
  {
    "course_id": "c-itcs-5235",
    "required_course_id": "c-itcs-4120"
  },
  {
    "course_id": "c-itcs-5236",
    "required_course_id": "c-itcs-6150"
  },
  {
    "course_id": "c-itcs-6101",
    "required_course_id": "c-itcs-5356"
  },
  {
    "course_id": "c-itcs-6102",
    "required_course_id": "c-itcs-5356"
  },
  {
    "course_id": "c-itcs-6115",
    "required_course_id": "c-itcs-6114"
  },
  {
    "course_id": "c-itcs-6144",
    "required_course_id": "c-itcs-6114"
  },
  {
    "course_id": "c-itcs-6152",
    "required_course_id": "c-itcs-6114"
  },
  {
    "course_id": "c-itcs-6155",
    "required_course_id": "c-itcs-6162"
  },
  {
    "course_id": "c-itcs-6156",
    "required_course_id": "c-itcs-5356"
  },
  {
    "course_id": "c-itcs-6157",
    "required_course_id": "c-itcs-6160"
  },
  {
    "course_id": "c-itcs-6163",
    "required_course_id": "c-itcs-6160"
  },
  {
    "course_id": "c-itcs-6167",
    "required_course_id": "c-itcs-6166"
  },
  {
    "course_id": "c-itcs-6169",
    "required_course_id": "c-itcs-3156"
  },
  {
    "course_id": "c-itcs-6190",
    "required_course_id": "c-itcs-6114"
  },
  {
    "course_id": "c-itcs-6265",
    "required_course_id": "c-itcs-6162"
  },
  {
    "course_id": "c-itcs-6345",
    "required_course_id": "c-itcs-6100"
  },
  {
    "course_id": "c-itcs-8102",
    "required_course_id": "c-itcs-6156"
  },
  {
    "course_id": "c-itcs-8115",
    "required_course_id": "c-itcs-8114"
  },
  {
    "course_id": "c-itcs-8144",
    "required_course_id": "c-itcs-8114"
  },
  {
    "course_id": "c-itcs-8152",
    "required_course_id": "c-itcs-6114"
  },
  {
    "course_id": "c-itcs-8155",
    "required_course_id": "c-itcs-8162"
  },
  {
    "course_id": "c-itcs-8157",
    "required_course_id": "c-itcs-8160"
  },
  {
    "course_id": "c-itcs-8160",
    "required_course_id": "c-itcs-8114"
  },
  {
    "course_id": "c-itcs-8167",
    "required_course_id": "c-itcs-6166"
  },
  {
    "course_id": "c-itcs-8169",
    "required_course_id": "c-itcs-5356"
  },
  {
    "course_id": "c-itcs-8190",
    "required_course_id": "c-itcs-8114"
  },
  {
    "course_id": "c-itis-3105",
    "required_course_id": "c-itis-3135"
  },
  {
    "course_id": "c-itis-3105",
    "required_course_id": "c-itcs-1215"
  },
  {
    "course_id": "c-itis-3216",
    "required_course_id": "c-psyc-1101"
  },
  {
    "course_id": "c-itis-3246",
    "required_course_id": "c-itsc-3146"
  },
  {
    "course_id": "c-itis-3261",
    "required_course_id": "c-101"
  },
  {
    "course_id": "c-itis-3300",
    "required_course_id": "c-itis-3135"
  },
  {
    "course_id": "c-itis-3300",
    "required_course_id": "c-itsc-3160"
  },
  {
    "course_id": "c-itis-3320",
    "required_course_id": "c-109"
  },
  {
    "course_id": "c-itis-3320",
    "required_course_id": "c-itis-3300"
  },
  {
    "course_id": "c-itis-4164",
    "required_course_id": "c-itis-3135"
  },
  {
    "course_id": "c-itis-4166",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itis-4166",
    "required_course_id": "c-itsc-3160"
  },
  {
    "course_id": "c-itis-4180",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itis-4210",
    "required_course_id": "c-109"
  },
  {
    "course_id": "c-itis-4221",
    "required_course_id": "c-itis-3135"
  },
  {
    "course_id": "c-itis-4246",
    "required_course_id": "c-109"
  },
  {
    "course_id": "c-itis-4246",
    "required_course_id": "c-itis-3246"
  },
  {
    "course_id": "c-itis-4250",
    "required_course_id": "c-itis-3135"
  },
  {
    "course_id": "c-itis-4260",
    "required_course_id": "c-109"
  },
  {
    "course_id": "c-itis-4260",
    "required_course_id": "c-itsc-2181"
  },
  {
    "course_id": "c-itis-4260",
    "required_course_id": "c-stat-1220"
  },
  {
    "course_id": "c-itis-4261",
    "required_course_id": "c-itsc-3146"
  },
  {
    "course_id": "c-itis-4270",
    "required_course_id": "c-itcs-3153"
  },
  {
    "course_id": "c-itis-4271",
    "required_course_id": "c-itcs-3156"
  },
  {
    "course_id": "c-itis-4310",
    "required_course_id": "c-itsc-3160"
  },
  {
    "course_id": "c-itis-4390",
    "required_course_id": "c-itis-3135"
  },
  {
    "course_id": "c-itis-4390",
    "required_course_id": "c-itis-3130"
  },
  {
    "course_id": "c-itis-4420",
    "required_course_id": "c-109"
  },
  {
    "course_id": "c-itis-5135",
    "required_course_id": "c-itis-5101"
  },
  {
    "course_id": "c-itis-5210",
    "required_course_id": "c-itis-6200"
  },
  {
    "course_id": "c-itis-5260",
    "required_course_id": "c-itis-6200"
  },
  {
    "course_id": "c-itis-5261",
    "required_course_id": "c-itsc-3146"
  },
  {
    "course_id": "c-itis-5270",
    "required_course_id": "c-itcs-6150"
  },
  {
    "course_id": "c-itis-5271",
    "required_course_id": "c-itcs-5154"
  },
  {
    "course_id": "c-itis-5280",
    "required_course_id": "c-itis-5180"
  },
  {
    "course_id": "c-itis-5310",
    "required_course_id": "c-itcs-6160"
  },
  {
    "course_id": "c-itis-5310",
    "required_course_id": "c-itis-6120"
  },
  {
    "course_id": "c-itis-5390",
    "required_course_id": "c-itis-6400"
  },
  {
    "course_id": "c-itis-6150",
    "required_course_id": "c-itcs-6177"
  },
  {
    "course_id": "c-itis-6150",
    "required_course_id": "c-itis-5221"
  },
  {
    "course_id": "c-itis-6150",
    "required_course_id": "c-itis-6112"
  },
  {
    "course_id": "c-itis-6150",
    "required_course_id": "c-itis-8112"
  },
  {
    "course_id": "c-itis-6162",
    "required_course_id": "c-itcs-6160"
  },
  {
    "course_id": "c-itis-6163",
    "required_course_id": "c-itis-6120"
  },
  {
    "course_id": "c-itis-6177",
    "required_course_id": "c-itis-5166"
  },
  {
    "course_id": "c-itis-6210",
    "required_course_id": "c-itis-6200"
  },
  {
    "course_id": "c-itis-6220",
    "required_course_id": "c-itis-6200"
  },
  {
    "course_id": "c-itis-6230",
    "required_course_id": "c-itis-6200"
  },
  {
    "course_id": "c-itis-6268",
    "required_course_id": "c-itis-6167"
  },
  {
    "course_id": "c-itis-6320",
    "required_course_id": "c-itis-6200"
  },
  {
    "course_id": "c-itis-6330",
    "required_course_id": "c-itis-6200"
  },
  {
    "course_id": "c-itis-8150",
    "required_course_id": "c-itis-5221"
  },
  {
    "course_id": "c-itis-8150",
    "required_course_id": "c-itis-6112"
  },
  {
    "course_id": "c-itis-8150",
    "required_course_id": "c-itis-8112"
  },
  {
    "course_id": "c-itis-8167",
    "required_course_id": "c-itcs-6166"
  },
  {
    "course_id": "c-itis-8210",
    "required_course_id": "c-itis-8200"
  },
  {
    "course_id": "c-itis-8220",
    "required_course_id": "c-itis-8200"
  },
  {
    "course_id": "c-itis-8230",
    "required_course_id": "c-itis-8200"
  },
  {
    "course_id": "c-itis-8268",
    "required_course_id": "c-itis-6167"
  },
  {
    "course_id": "c-itis-8330",
    "required_course_id": "c-itis-8200"
  },
  {
    "course_id": "c-itsc-2181",
    "required_course_id": "c-102"
  },
  {
    "course_id": "c-itsc-3146",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itsc-3146",
    "required_course_id": "c-itsc-2181"
  },
  {
    "course_id": "c-itsc-3160",
    "required_course_id": "c-102"
  },
  {
    "course_id": "c-itsc-4155",
    "required_course_id": "c-104"
  },
  {
    "course_id": "c-itsc-4155",
    "required_course_id": "c-105"
  },
  {
    "course_id": "c-itsc-4682",
    "required_course_id": "c-itsc-4681"
  },
  {
    "course_id": "c-itsc-4750",
    "required_course_id": "c-itsc-3790"
  },
  {
    "course_id": "c-itsc-4851",
    "required_course_id": "c-itsc-4850"
  },
  {
    "course_id": "c-itsc-4991",
    "required_course_id": "c-itsc-4155"
  },
  {
    "course_id": "c-binf-3121",
    "required_course_id": "c-binf-2111"
  },
  {
    "course_id": "c-binf-3121",
    "required_course_id": "c-math-1103"
  },
  {
    "course_id": "c-binf-3121",
    "required_course_id": "c-math-1120"
  },
  {
    "course_id": "c-binf-3121",
    "required_course_id": "c-110"
  },
  {
    "course_id": "c-binf-3121",
    "required_course_id": "c-stat-1220"
  },
  {
    "course_id": "c-binf-3121",
    "required_course_id": "c-stat-1221"
  },
  {
    "course_id": "c-binf-3121",
    "required_course_id": "c-112"
  },
  {
    "course_id": "c-binf-3201",
    "required_course_id": "c-biol-2120"
  },
  {
    "course_id": "c-binf-4600",
    "required_course_id": "c-binf-3101"
  },
  {
    "course_id": "c-biol-2130",
    "required_course_id": "c-biol-2120"
  },
  {
    "course_id": "c-biol-2130",
    "required_course_id": "c-biol-2120l"
  },
  {
    "course_id": "c-biol-2130l",
    "required_course_id": "c-biol-2120"
  },
  {
    "course_id": "c-biol-2130l",
    "required_course_id": "c-biol-2120l"
  },
  {
    "course_id": "c-biol-3111",
    "required_course_id": "c-biol-2120"
  },
  {
    "course_id": "c-biol-3111",
    "required_course_id": "c-biol-2130"
  },
  {
    "course_id": "c-biol-3111",
    "required_course_id": "c-chem-1252"
  },
  {
    "course_id": "c-biol-3111",
    "required_course_id": "c-chem-1252l"
  },
  {
    "course_id": "c-biol-3166",
    "required_course_id": "c-biol-2120"
  },
  {
    "course_id": "c-biol-3166",
    "required_course_id": "c-biol-2130"
  },
  {
    "course_id": "c-biol-3166",
    "required_course_id": "c-chem-1252"
  },
  {
    "course_id": "c-biol-3166",
    "required_course_id": "c-chem-1252l"
  },
  {
    "course_id": "c-chem-1251",
    "required_course_id": "c-math-1100"
  },
  {
    "course_id": "c-chem-1251",
    "required_course_id": "c-math-1101"
  },
  {
    "course_id": "c-chem-1251l",
    "required_course_id": "c-chem-1251"
  },
  {
    "course_id": "c-chem-1252",
    "required_course_id": "c-chem-1251"
  },
  {
    "course_id": "c-chem-1252l",
    "required_course_id": "c-chem-1251"
  },
  {
    "course_id": "c-chem-1252l",
    "required_course_id": "c-chem-1251l"
  },
  {
    "course_id": "c-chem-2131",
    "required_course_id": "c-chem-1251"
  },
  {
    "course_id": "c-chem-2131",
    "required_course_id": "c-chem-1252"
  },
  {
    "course_id": "c-chem-2131l",
    "required_course_id": "c-chem-1251"
  },
  {
    "course_id": "c-chem-2131l",
    "required_course_id": "c-chem-1251l"
  },
  {
    "course_id": "c-chem-2131l",
    "required_course_id": "c-chem-1252"
  },
  {
    "course_id": "c-chem-2131l",
    "required_course_id": "c-chem-1252l"
  },
  {
    "course_id": "c-chem-2132",
    "required_course_id": "c-chem-2131"
  },
  {
    "course_id": "c-chem-2132l",
    "required_course_id": "c-chem-2131l"
  },
  {
    "course_id": "c-chem-4165",
    "required_course_id": "c-chem-2132"
  },
  {
    "course_id": "c-itai-3155",
    "required_course_id": "c-itai-2153"
  },
  {
    "course_id": "c-math-2165",
    "required_course_id": "c-engr-1302"
  },
  {
    "course_id": "c-math-2165",
    "required_course_id": "c-101"
  },
  {
    "course_id": "c-math-2165",
    "required_course_id": "c-110"
  },
  {
    "course_id": "c-phys-1101",
    "required_course_id": "c-math-1100"
  },
  {
    "course_id": "c-phys-1101",
    "required_course_id": "c-math-1101"
  },
  {
    "course_id": "c-phys-1101",
    "required_course_id": "c-math-1103"
  },
  {
    "course_id": "c-phys-1101",
    "required_course_id": "c-math-1120"
  },
  {
    "course_id": "c-phys-1101",
    "required_course_id": "c-110"
  },
  {
    "course_id": "c-phys-1101l",
    "required_course_id": "c-phys-1101"
  },
  {
    "course_id": "c-phys-1102",
    "required_course_id": "c-phys-1101"
  },
  {
    "course_id": "c-phys-1102l",
    "required_course_id": "c-phys-1101l"
  },
  {
    "course_id": "c-phys-1102l",
    "required_course_id": "c-phys-2101l"
  },
  {
    "course_id": "c-phys-2101",
    "required_course_id": "c-110"
  },
  {
    "course_id": "c-phys-2101l",
    "required_course_id": "c-phys-2101"
  },
  {
    "course_id": "c-phys-2102",
    "required_course_id": "c-phys-2101"
  },
  {
    "course_id": "c-phys-2102l",
    "required_course_id": "c-phys-2101l"
  },
  {
    "course_id": "c-phys-2102l",
    "required_course_id": "c-phys-1101l"
  }
];

export const mockMajors: MockMajor[] = [
  {
    "major_id": "m-cs-bs",
    "alpha_code": "ITSC",
    "title": "Computer Science (Major Core)",
    "type": "BS",
    "description": "Shared major core used across Computer Science concentrations: Core Computing (ITSC 1212, 1213, 1600/2600, 2175/MATH 2165, 2214, 3688), B.S. Systems & Software (ITSC 2181, 3146, 3155), Calculus I & II (MATH 1241, 1242), Linear Algebra (MATH 2164), and Probability & Statistics (STAT 2122). Note: B.A. concentrations use the Core Computing subset (ITSC 1212, 1213, 1600/2600, 2175, 2214, 3688)."
  },
  {
    "major_id": "m-cs-bs-ai",
    "alpha_code": "ITSC",
    "title": "Computer Science: AI, Robotics, and Gaming",
    "type": "BS",
    "description": "Concentration-specific requirements for Computer Science (B.S.): select 1 required foundation course from ITCS 3153 (Intro to AI) or ITCS 3156 (Intro to ML), plus 4 concentration electives (12 cr) in AI, graphics, robotics, vision, or game development and 2 CCI technical electives (6 cr), in addition to the B.S. Major Core."
  },
  {
    "major_id": "m-cs-bs-bio",
    "alpha_code": "ITSC",
    "title": "Computer Science: Bioinformatics",
    "type": "BS",
    "description": "Concentration-specific required courses for Bioinformatics (B.S.), in addition to the B.S. Major Core, plus 3 Bioinformatics concentration electives (one statistics/mining course, one law/business course, and one algorithms/genomics course)."
  },
  {
    "major_id": "m-cs-bs-cyber",
    "alpha_code": "ITSC",
    "title": "Computer Science: Cybersecurity",
    "type": "BS",
    "description": "Concentration-specific required courses for Cybersecurity (B.S.), in addition to the B.S. Major Core, plus 1 required security option (ITIS 4250, 4214, or 4261) and 1 upper-division CCI technical elective (3 cr)."
  },
  {
    "major_id": "m-cs-bs-ds",
    "alpha_code": "ITSC",
    "title": "Computer Science: Data Science",
    "type": "BS",
    "description": "Concentration-specific required courses for Data Science (B.S.), in addition to the B.S. Major Core, plus 3 concentration electives (9 cr) in ML, cloud analytics, visualization, or NLP and 2 CCI technical electives (6 cr)."
  },
  {
    "major_id": "m-cs-bs-sys",
    "alpha_code": "ITSC",
    "title": "Computer Science: Systems and Networks",
    "type": "BS",
    "description": "Concentration-specific requirements for Systems and Networks (B.S.), in addition to the B.S. Major Core: select 5 courses (15 cr) from the concentration elective pool (OS, networks, cloud, compilers, parallel computing, security, database) and 2 CCI technical electives (6 cr)."
  },
  {
    "major_id": "m-cs-bs-web",
    "alpha_code": "ITSC",
    "title": "Computer Science: Web/Mobile Development and Software Engineering",
    "type": "BS",
    "description": "Concentration-specific required courses for Web/Mobile Development and Software Engineering (B.S.), in addition to the B.S. Major Core, plus 3 concentration electives (9 cr) across OO systems, HCI/prototyping, testing, backend, or mobile and 2 CCI technical electives (6 cr)."
  },
  {
    "major_id": "m-cs-ba-aise",
    "alpha_code": "ITSC",
    "title": "Computer Science: AI-Assisted Software Engineering",
    "type": "BA",
    "description": "Concentration-specific required courses and Advanced Statistics (STAT 2223) for AI-Assisted Software Engineering (B.A.), in addition to the B.A. Major Core, plus an optional 1-semester technical elective if not completing a 2-semester capstone."
  },
  {
    "major_id": "m-cs-ba-bio",
    "alpha_code": "ITSC",
    "title": "Computer Science: Bioinformatics",
    "type": "BA",
    "description": "Concentration-specific required courses, Advanced Statistics (BINF 3121), and related Biology/Chemistry sciences for Bioinformatics (B.A.), in addition to the B.A. Major Core, plus 3 Bioinformatics concentration electives."
  },
  {
    "major_id": "m-cs-ba-hci",
    "alpha_code": "ITSC",
    "title": "Computer Science: Human-Computer Interaction",
    "type": "BA",
    "description": "Concentration-specific required courses and Advanced Statistics (STAT 2223) for Human-Computer Interaction (B.A.), in addition to the B.A. Major Core, plus 2 HCI electives (6 cr) and 3 CCI technical electives (9 cr)."
  },
  {
    "major_id": "m-cs-ba-it",
    "alpha_code": "ITSC",
    "title": "Computer Science: Information Technology",
    "type": "BA",
    "description": "Concentration-specific required courses and Advanced Statistics (STAT 2223) for Information Technology (B.A.), in addition to the B.A. Major Core, plus 6 upper-division CCI technical electives (18 cr)."
  },
  {
    "major_id": "m-cs-ba-premed",
    "alpha_code": "ITSC",
    "title": "Computer Science: Pre-medical Bioinformatics",
    "type": "BA",
    "description": "Concentration-specific required courses, Bioinformatics Statistics (BINF 3121), and Medical Preparation sciences for Pre-medical Bioinformatics (B.A.), plus a full Physics sequence (PHYS 1101/L-1102/L or PHYS 2101/L-2102/L) and upper-division BINF electives. Uses ITSC 1212, 1213, 2214, and 1600/2600 from the Major Core."
  }
];

export const mockMinors: MockMinor[] = [
  {
    "minor_id": "min-ai-sys",
    "alpha_code": "ITAI",
    "title": "AI Systems Development",
    "description": "Minor in AI Systems Development (17+ cr): required core programming (ITSC 1212, ITSC 1213) and project capstone (ITAI 3155), plus 6 credit hours from HCAI 1100, ITCS 3153, and ITAI 2153."
  },
  {
    "minor_id": "min-binf",
    "alpha_code": "BINF",
    "title": "Bioinformatics and Genomics",
    "description": "Minor in Bioinformatics and Genomics (15-16 cr): required foundational BINF sequence plus 1 quantitative elective (BINF 3121 or BINF 4211)."
  },
  {
    "minor_id": "min-ds",
    "alpha_code": "ITSC",
    "title": "Data Science",
    "description": "Minor in Data Science (17+ cr): required computing sequence (ITSC 1212, 1213, 2214) plus 2 concentration electives from ITCS 3162, ITCS 3190, or ITSC 3160."
  },
  {
    "minor_id": "min-hcd",
    "alpha_code": "ITIS",
    "title": "Human-Centered Design",
    "description": "Minor in Human-Centered Design (15 cr): required design foundation (ITSC 1110, ITIS 3130, ITIS 4350) plus 2 upper-division HCI electives."
  },
  {
    "minor_id": "min-ip",
    "alpha_code": "ITSC",
    "title": "Interactive Programming",
    "description": "Minor in Interactive Programming (18 cr): required programming core (ITSC 1212, 1213, 2214) plus 1 HCI course (ITIS 3130 or 4350) and 1 web/mobile course (ITIS 3135 or 4180)."
  },
  {
    "minor_id": "min-sd",
    "alpha_code": "ITSC",
    "title": "Software Development",
    "description": "Minor in Software Development (18 cr): required software engineering sequence (ITSC 1212, 1213, 2214, ITSC 3155) plus 1 upper-division development elective."
  },
  {
    "minor_id": "min-ss",
    "alpha_code": "ITSC",
    "title": "Software Systems",
    "description": "Minor in Software Systems (17+ cr): required computing sequence (ITSC 1212, 1213, 2214) plus 2 systems electives from ITCS 3166, ITCS 4145, ITSC 3155, or ITSC 3160."
  }
];

export const mockMajorRequirements: MockMajorRequirement[] = [
  {
    "major_id": "m-cs-bs",
    "course_id": "c-101"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-102"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-itsc-1600"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-103"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-itsc-2181"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-104"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-itsc-3146"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-105"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-itsc-3688"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-110"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-111"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-math-2164"
  },
  {
    "major_id": "m-cs-bs",
    "course_id": "c-112"
  },
  {
    "major_id": "m-cs-bs-bio",
    "course_id": "c-binf-1101"
  },
  {
    "major_id": "m-cs-bs-bio",
    "course_id": "c-binf-2111"
  },
  {
    "major_id": "m-cs-bs-bio",
    "course_id": "c-binf-3101"
  },
  {
    "major_id": "m-cs-bs-bio",
    "course_id": "c-binf-4600"
  },
  {
    "major_id": "m-cs-bs-cyber",
    "course_id": "c-itis-3135"
  },
  {
    "major_id": "m-cs-bs-cyber",
    "course_id": "c-109"
  },
  {
    "major_id": "m-cs-bs-cyber",
    "course_id": "c-itis-3246"
  },
  {
    "major_id": "m-cs-bs-cyber",
    "course_id": "c-itis-4221"
  },
  {
    "major_id": "m-cs-bs-cyber",
    "course_id": "c-itis-4260"
  },
  {
    "major_id": "m-cs-bs-cyber",
    "course_id": "c-itsc-3160"
  },
  {
    "major_id": "m-cs-bs-ds",
    "course_id": "c-itcs-3162"
  },
  {
    "major_id": "m-cs-bs-ds",
    "course_id": "c-itsc-3160"
  },
  {
    "major_id": "m-cs-bs-web",
    "course_id": "c-itis-3135"
  },
  {
    "major_id": "m-cs-bs-web",
    "course_id": "c-itis-3310"
  },
  {
    "major_id": "m-cs-bs-web",
    "course_id": "c-itis-4221"
  },
  {
    "major_id": "m-cs-bs-web",
    "course_id": "c-itsc-3160"
  },
  {
    "major_id": "m-cs-ba-aise",
    "course_id": "c-itis-3135"
  },
  {
    "major_id": "m-cs-ba-aise",
    "course_id": "c-itis-3310"
  },
  {
    "major_id": "m-cs-ba-aise",
    "course_id": "c-itis-4164"
  },
  {
    "major_id": "m-cs-ba-aise",
    "course_id": "c-itis-4166"
  },
  {
    "major_id": "m-cs-ba-aise",
    "course_id": "c-itsc-3160"
  },
  {
    "major_id": "m-cs-ba-aise",
    "course_id": "c-stat-2223"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-binf-1101"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-binf-2111"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-binf-3101"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-binf-3121"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-binf-4600"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-biol-2120"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-biol-2130"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-biol-3111"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-biol-3166"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-chem-1251"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-chem-1251l"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-chem-1252"
  },
  {
    "major_id": "m-cs-ba-bio",
    "course_id": "c-chem-1252l"
  },
  {
    "major_id": "m-cs-ba-hci",
    "course_id": "c-itis-3130"
  },
  {
    "major_id": "m-cs-ba-hci",
    "course_id": "c-itis-3135"
  },
  {
    "major_id": "m-cs-ba-hci",
    "course_id": "c-itis-3140"
  },
  {
    "major_id": "m-cs-ba-hci",
    "course_id": "c-itis-4350"
  },
  {
    "major_id": "m-cs-ba-hci",
    "course_id": "c-stat-2223"
  },
  {
    "major_id": "m-cs-ba-it",
    "course_id": "c-itis-3130"
  },
  {
    "major_id": "m-cs-ba-it",
    "course_id": "c-itis-3135"
  },
  {
    "major_id": "m-cs-ba-it",
    "course_id": "c-109"
  },
  {
    "major_id": "m-cs-ba-it",
    "course_id": "c-itis-3300"
  },
  {
    "major_id": "m-cs-ba-it",
    "course_id": "c-itsc-3160"
  },
  {
    "major_id": "m-cs-ba-it",
    "course_id": "c-stat-2223"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-binf-1101"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-binf-2111"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-binf-3101"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-binf-3121"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-binf-3201"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-binf-4600"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-biol-2120"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-biol-2120l"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-biol-2130"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-biol-2130l"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-biol-3111"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-chem-1251"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-chem-1251l"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-chem-1252"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-chem-1252l"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-chem-2131"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-chem-2131l"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-chem-2132"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-chem-2132l"
  },
  {
    "major_id": "m-cs-ba-premed",
    "course_id": "c-chem-4165"
  }
];

export const mockMinorRequirements: MockMinorRequirement[] = [
  {
    "minor_id": "min-ai-sys",
    "course_id": "c-itai-3155"
  },
  {
    "minor_id": "min-ai-sys",
    "course_id": "c-101"
  },
  {
    "minor_id": "min-ai-sys",
    "course_id": "c-102"
  },
  {
    "minor_id": "min-binf",
    "course_id": "c-binf-1101"
  },
  {
    "minor_id": "min-binf",
    "course_id": "c-binf-2111"
  },
  {
    "minor_id": "min-binf",
    "course_id": "c-binf-3101"
  },
  {
    "minor_id": "min-binf",
    "course_id": "c-binf-4600"
  },
  {
    "minor_id": "min-ds",
    "course_id": "c-101"
  },
  {
    "minor_id": "min-ds",
    "course_id": "c-102"
  },
  {
    "minor_id": "min-ds",
    "course_id": "c-104"
  },
  {
    "minor_id": "min-hcd",
    "course_id": "c-itis-3130"
  },
  {
    "minor_id": "min-hcd",
    "course_id": "c-itis-4350"
  },
  {
    "minor_id": "min-hcd",
    "course_id": "c-itsc-1110"
  },
  {
    "minor_id": "min-ip",
    "course_id": "c-101"
  },
  {
    "minor_id": "min-ip",
    "course_id": "c-102"
  },
  {
    "minor_id": "min-ip",
    "course_id": "c-104"
  },
  {
    "minor_id": "min-sd",
    "course_id": "c-101"
  },
  {
    "minor_id": "min-sd",
    "course_id": "c-102"
  },
  {
    "minor_id": "min-sd",
    "course_id": "c-104"
  },
  {
    "minor_id": "min-sd",
    "course_id": "c-105"
  },
  {
    "minor_id": "min-ss",
    "course_id": "c-101"
  },
  {
    "minor_id": "min-ss",
    "course_id": "c-102"
  },
  {
    "minor_id": "min-ss",
    "course_id": "c-104"
  }
];

export function getPrerequisiteCourses(courseId: string): MockCourse[] {
  const reqIds = mockPrerequisites
    .filter((p) => p.course_id === courseId)
    .map((p) => p.required_course_id);
  return mockCourses.filter((c) => reqIds.includes(c.course_id));
}

export function getUnlockedCourses(courseId: string): MockCourse[] {
  const targetIds = mockPrerequisites
    .filter((p) => p.required_course_id === courseId)
    .map((p) => p.course_id);
  return mockCourses.filter((c) => targetIds.includes(c.course_id));
}

export function getCoursesForMajor(majorId: string): MockCourse[] {
  const courseIds = mockMajorRequirements
    .filter((mr) => mr.major_id === majorId)
    .map((mr) => mr.course_id);
  return mockCourses.filter((c) => courseIds.includes(c.course_id));
}

export function getCoursesForMinor(minorId: string): MockCourse[] {
  const courseIds = mockMinorRequirements
    .filter((mr) => mr.minor_id === minorId)
    .map((mr) => mr.course_id);
  return mockCourses.filter((c) => courseIds.includes(c.course_id));
}
