/* Generated from the backend: article-sample.tex + fixtures/power/rewrite-valid.json (spec 004). */
import { PowerResult } from '../core/power/power.models';

export const POWER_ORIGINAL_TEX = "\\documentclass[11pt]{article}\n\\usepackage[margin=2cm]{geometry}\n\\usepackage{hyperref}\n\\newcommand{\\role}[2]{\\textbf{#1} \\hfill #2\\\\}\n\n\\begin{document}\n\\begin{center}\n{\\LARGE Jane Doe}\\\\\njane.doe@example.com \\textbar{} +971 50 123 4567 \\textbar{} \\href{https://linkedin.com/in/jane-doe-dev}{LinkedIn}\n\\end{center}\n\n% secret note: ask for a raise before applying\n\\section*{Summary}\nBackend developer with six years of experience building Java services for payments. Comfortable owning features from design to production support.\n\n\\section*{Experience}\n\\role{Senior Backend Developer, Acme Corp}{2020 -- Present}\n\\begin{itemize}\n  \\item Developed payment services in Java with Spring Boot, handling 50\\% of the company's card traffic.\n  \\item Led a team of four engineers and introduced weekly design reviews for R\\&D projects.\n  \\item Improved API response times by caching reference data and tuning SQL queries.\n\\end{itemize}\n\n\\role{Backend Developer, Beta LLC}{2018 -- 2020}\n\\begin{itemize}\n  \\item Designed PostgreSQL schemas and wrote SQL reports for the finance department.\n  \\item Built an internal deployment tool, packaging every service as a Docker image.\n\\end{itemize}\n\n\\section*{Skills}\nJava, Spring Boot, SQL, PostgreSQL, Git\n\n\\section*{Education}\nBSc Computer Science, Cairo University, 2018\n\\end{document}\n";

/** Backend output with every change applied (PowerResultAssembler.apply). */
export const POWER_ALL_ACCEPTED_TEX = "\\documentclass[11pt]{article}\n\\usepackage[margin=2cm]{geometry}\n\\usepackage{hyperref}\n\\newcommand{\\role}[2]{\\textbf{#1} \\hfill #2\\\\}\n\n\\begin{document}\n\\begin{center}\n{\\LARGE Jane Doe}\\\\\njane.doe@example.com \\textbar{} +971 50 123 4567 \\textbar{} \\href{https://linkedin.com/in/jane-doe-dev}{LinkedIn}\n\\end{center}\n\n% secret note: ask for a raise before applying\n\\section*{Summary}\nBackend developer with six years of experience building Java services for payments. Comfortable owning features from design to production support.\n\n\\section*{Experience}\n\\role{Senior Backend Developer, Acme Corp}{2020 -- Present}\n\\begin{itemize}\n  \\item Developed backend payment services in Java with Spring Boot, handling 50\\% of the company's card traffic.\n  \\item Improved API response times for payment services by caching reference data and tuning SQL queries.\n  \\item Led a team of four engineers and introduced weekly design reviews for R\\&D projects.\n\\end{itemize}\n\n\\role{Backend Developer, Beta LLC}{2018 -- 2020}\n\\begin{itemize}\n  \\item Designed PostgreSQL schemas and wrote SQL reports for the finance department.\n  \\item Built an internal deployment tool, packaging every service as a Docker image.\n\\end{itemize}\n\n\\section*{Skills}\nJava, Spring Boot, SQL, PostgreSQL, Docker, Git\n\n\\section*{Education}\nBSc Computer Science, Cairo University, 2018\n\\end{document}\n";

export const POWER_RESULT: PowerResult = {
  "option": "CLAUDE",
  "document": {
    "pieces": [
      {
        "kind": "FIXED",
        "text": "\\documentclass[11pt]{article}\n\\usepackage[margin=2cm]{geometry}\n\\usepackage{hyperref}\n\\newcommand{\\role}[2]{\\textbf{#1} \\hfill #2\\\\}\n\n\\begin{document}\n\\begin{center}\n{\\LARGE ",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S1",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "}\\\\\n",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S2",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": " \\href{https://linkedin.com/in/jane-doe-dev}{",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S3",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "}\n\\end{center}\n\n% secret note: ask for a raise before applying\n\\section*{",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S4",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "}\n",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S5",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "\n\n\\section*{",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S6",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "}\n\\role{",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S7",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "}{",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S8",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "}\n\\begin{itemize}\n  ",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "GROUP",
        "text": null,
        "segmentId": null,
        "groupId": "G1"
      },
      {
        "kind": "FIXED",
        "text": "\n\\end{itemize}\n\n\\role{",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S12",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "}{2018 -- 2020}\n\\begin{itemize}\n  ",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "GROUP",
        "text": null,
        "segmentId": null,
        "groupId": "G2"
      },
      {
        "kind": "FIXED",
        "text": "\n\\end{itemize}\n\n\\section*{",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S15",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "}\n",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S16",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "\n\n\\section*{",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S17",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "}\n",
        "segmentId": null,
        "groupId": null
      },
      {
        "kind": "SEGMENT",
        "text": null,
        "segmentId": "S18",
        "groupId": null
      },
      {
        "kind": "FIXED",
        "text": "\n\\end{document}\n",
        "segmentId": null,
        "groupId": null
      }
    ],
    "segments": [
      {
        "id": "S1",
        "original": "Jane Doe",
        "locked": true
      },
      {
        "id": "S2",
        "original": "jane.doe@example.com \\textbar{} +971 50 123 4567 \\textbar{}",
        "locked": true
      },
      {
        "id": "S3",
        "original": "LinkedIn",
        "locked": true
      },
      {
        "id": "S4",
        "original": "Summary",
        "locked": true
      },
      {
        "id": "S5",
        "original": "Backend developer with six years of experience building Java services for payments. Comfortable owning features from design to production support.",
        "locked": false
      },
      {
        "id": "S6",
        "original": "Experience",
        "locked": true
      },
      {
        "id": "S7",
        "original": "Senior Backend Developer, Acme Corp",
        "locked": true
      },
      {
        "id": "S8",
        "original": "2020 -- Present",
        "locked": true
      },
      {
        "id": "S9",
        "original": "Developed payment services in Java with Spring Boot, handling 50\\% of the company's card traffic.",
        "locked": false
      },
      {
        "id": "S10",
        "original": "Led a team of four engineers and introduced weekly design reviews for R\\&D projects.",
        "locked": false
      },
      {
        "id": "S11",
        "original": "Improved API response times by caching reference data and tuning SQL queries.",
        "locked": false
      },
      {
        "id": "S12",
        "original": "Backend Developer, Beta LLC",
        "locked": true
      },
      {
        "id": "S13",
        "original": "Designed PostgreSQL schemas and wrote SQL reports for the finance department.",
        "locked": false
      },
      {
        "id": "S14",
        "original": "Built an internal deployment tool, packaging every service as a Docker image.",
        "locked": false
      },
      {
        "id": "S15",
        "original": "Skills",
        "locked": true
      },
      {
        "id": "S16",
        "original": "Java, Spring Boot, SQL, PostgreSQL, Git",
        "locked": false
      },
      {
        "id": "S17",
        "original": "Education",
        "locked": true
      },
      {
        "id": "S18",
        "original": "BSc Computer Science, Cairo University, 2018",
        "locked": true
      }
    ],
    "groups": [
      {
        "id": "G1",
        "items": [
          {
            "id": "G1.1",
            "pieces": [
              {
                "kind": "FIXED",
                "text": "\\item ",
                "segmentId": null,
                "groupId": null
              },
              {
                "kind": "SEGMENT",
                "text": null,
                "segmentId": "S9",
                "groupId": null
              }
            ]
          },
          {
            "id": "G1.2",
            "pieces": [
              {
                "kind": "FIXED",
                "text": "\\item ",
                "segmentId": null,
                "groupId": null
              },
              {
                "kind": "SEGMENT",
                "text": null,
                "segmentId": "S10",
                "groupId": null
              }
            ]
          },
          {
            "id": "G1.3",
            "pieces": [
              {
                "kind": "FIXED",
                "text": "\\item ",
                "segmentId": null,
                "groupId": null
              },
              {
                "kind": "SEGMENT",
                "text": null,
                "segmentId": "S11",
                "groupId": null
              }
            ]
          }
        ],
        "separators": [
          "\n  ",
          "\n  "
        ]
      },
      {
        "id": "G2",
        "items": [
          {
            "id": "G2.1",
            "pieces": [
              {
                "kind": "FIXED",
                "text": "\\item ",
                "segmentId": null,
                "groupId": null
              },
              {
                "kind": "SEGMENT",
                "text": null,
                "segmentId": "S13",
                "groupId": null
              }
            ]
          },
          {
            "id": "G2.2",
            "pieces": [
              {
                "kind": "FIXED",
                "text": "\\item ",
                "segmentId": null,
                "groupId": null
              },
              {
                "kind": "SEGMENT",
                "text": null,
                "segmentId": "S14",
                "groupId": null
              }
            ]
          }
        ],
        "separators": [
          "\n  "
        ]
      }
    ]
  },
  "requirements": [
    {
      "id": "R1",
      "text": "5+ years of backend development with Java and Spring Boot",
      "category": "EXPERIENCE",
      "priority": "MUST",
      "before": "PARTIAL",
      "after": "MET"
    },
    {
      "id": "R2",
      "text": "Experience designing REST APIs and working with PostgreSQL",
      "category": "SKILLS",
      "priority": "MUST",
      "before": "PARTIAL",
      "after": "MET"
    },
    {
      "id": "R3",
      "text": "Experience with Docker and Kubernetes in production",
      "category": "SKILLS",
      "priority": "MUST",
      "before": "PARTIAL",
      "after": "MET"
    },
    {
      "id": "R4",
      "text": "Experience leading or mentoring engineers",
      "category": "EXPERIENCE",
      "priority": "NICE",
      "before": "MET",
      "after": "MET"
    },
    {
      "id": "R5",
      "text": "Familiarity with Kafka or other event streaming platforms",
      "category": "SKILLS",
      "priority": "NICE",
      "before": "GAP",
      "after": "GAP"
    },
    {
      "id": "R6",
      "text": "Bachelor's degree in Computer Science or similar",
      "category": "EDUCATION",
      "priority": "NICE",
      "before": "MET",
      "after": "MET"
    }
  ],
  "changes": [
    {
      "id": "C1",
      "type": "REWORD",
      "segmentId": "S9",
      "groupId": null,
      "before": "Developed payment services in Java with Spring Boot, handling 50\\% of the company's card traffic.",
      "after": "Developed backend payment services in Java with Spring Boot, handling 50\\% of the company's card traffic.",
      "order": null,
      "requirementIds": [
        "R1"
      ],
      "evidence": [
        "Developed payment services in Java with Spring Boot"
      ],
      "reason": "Uses the job's wording 'backend' for work already described."
    },
    {
      "id": "C2",
      "type": "SURFACE",
      "segmentId": "S16",
      "groupId": null,
      "before": "Java, Spring Boot, SQL, PostgreSQL, Git",
      "after": "Java, Spring Boot, SQL, PostgreSQL, Docker, Git",
      "order": null,
      "requirementIds": [
        "R3"
      ],
      "evidence": [
        "packaging every service as a Docker image"
      ],
      "reason": "Docker is already used in a project; listing it under skills makes it visible."
    },
    {
      "id": "C3",
      "type": "REWORD",
      "segmentId": "S11",
      "groupId": null,
      "before": "Improved API response times by caching reference data and tuning SQL queries.",
      "after": "Improved API response times for payment services by caching reference data and tuning SQL queries.",
      "order": null,
      "requirementIds": [
        "R2"
      ],
      "evidence": [
        "Improved API response times by caching reference data"
      ],
      "reason": "Connects the API work to the payments domain."
    },
    {
      "id": "C4",
      "type": "REORDER",
      "segmentId": null,
      "groupId": "G1",
      "before": null,
      "after": null,
      "order": [
        "G1.1",
        "G1.3",
        "G1.2"
      ],
      "requirementIds": [
        "R2"
      ],
      "evidence": [],
      "reason": "Puts API work before team leadership."
    }
  ],
  "gaps": [
    {
      "requirementId": "R5",
      "requirementText": "Familiarity with Kafka or other event streaming platforms",
      "suggestion": "If you have used Kafka or another event streaming platform, state it explicitly with the project."
    }
  ],
  "summary": {
    "totalRequirements": 6,
    "addressedBefore": 5,
    "addressedAfter": 5,
    "changes": 4,
    "droppedChanges": 0
  },
  "notes": []
};
