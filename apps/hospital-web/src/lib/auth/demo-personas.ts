import "server-only";

export type DemoAccount = {
  role: string;
  email: string;
};

export type DemoAccountGroup = {
  label: string;
  accounts: readonly DemoAccount[];
};

export const DEMO_PASSWORD = ["Wumi", "@DevTest", "2026"].join("");

export const DEMO_ACCOUNT_GROUPS: readonly DemoAccountGroup[] = [
  {
    label: "Clinical Staff",
    accounts: [
      { role: "Doctor", email: "doctor@wumihealth.dev" },
      { role: "Nurse / Reception", email: "nurse@wumihealth.dev" },
      { role: "Lab Tech", email: "lab.tech@wumihealth.dev" },
      { role: "Pharmacist", email: "pharmacist@wumihealth.dev" },
    ],
  },
  {
    label: "Operations & Admin",
    accounts: [
      { role: "Clinic Admin", email: "clinic.admin@wumihealth.dev" },
      { role: "Hospital Admin", email: "hospital.admin@wumihealth.dev" },
      { role: "Super Admin", email: "superadmin@wumihealth.dev" },
    ],
  },
  {
    label: "Patient Portal",
    accounts: [{ role: "Patient", email: "patient@wumihealth.dev" }],
  },
];


export const DENTAL_DEMO_GROUP: DemoAccountGroup = {
  label: "Dental facility",
  accounts: [
    { role: "Dentist", email: "dentist@wumihealth.dev" },
    { role: "Dental Reception", email: "dental.reception@wumihealth.dev" },
    { role: "Dental Admin", email: "dental.admin@wumihealth.dev" },
    { role: "Dental Patient", email: "dental.patient@wumihealth.dev" },
  ],
};
