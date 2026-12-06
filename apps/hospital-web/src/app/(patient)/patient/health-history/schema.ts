/**
 * Wave 13 · Track 2 — health-history intake sections.
 *
 * INTAKE_SCHEMA is an exact copy of the JSON in authz.intake_section_schema() (migration
 * 20261207000262). scripts/health-history-intake.test.mjs fails if the two drift. The server
 * validates every save again; this copy only lets the form point at the field before a round trip.
 */

export const INTAKE_SCHEMA = {
  "about_you": {
    "answers": {
      "preferred_name": {
        "type": "text",
        "max": 80
      },
      "preferred_language": {
        "type": "enum",
        "values": [
          "urdu",
          "english",
          "punjabi",
          "sindhi",
          "pashto",
          "balochi",
          "saraiki",
          "other"
        ]
      },
      "city": {
        "type": "text",
        "max": 80
      },
      "marital_status": {
        "type": "enum",
        "values": [
          "single",
          "married",
          "divorced",
          "widowed",
          "prefer_not_to_say"
        ]
      }
    }
  },
  "emergency_contact": {
    "answers": {
      "none": {
        "type": "bool"
      },
      "name": {
        "type": "text",
        "min": 2,
        "max": 120
      },
      "phone": {
        "type": "phone"
      },
      "relation": {
        "type": "enum",
        "values": [
          "parent",
          "spouse",
          "sibling",
          "child",
          "friend",
          "other"
        ]
      }
    }
  },
  "allergies": {
    "answers": {
      "status": {
        "type": "enum",
        "required": true,
        "values": [
          "has_items",
          "none_known",
          "unknown",
          "prefer_not_to_say"
        ]
      }
    },
    "items": {
      "max": 30,
      "fields": {
        "id": {
          "type": "uuid"
        },
        "code_system": {
          "type": "text",
          "max": 200
        },
        "code_code": {
          "type": "text",
          "max": 64
        },
        "display": {
          "type": "text",
          "max": 200
        },
        "category": {
          "type": "enum",
          "required": true,
          "values": [
            "medication",
            "food",
            "environment",
            "other"
          ]
        },
        "reaction": {
          "type": "enum",
          "values": [
            "rash",
            "swelling",
            "breathing_difficulty",
            "stomach_upset",
            "anaphylaxis",
            "other",
            "unknown"
          ]
        },
        "severity": {
          "type": "enum",
          "values": [
            "mild",
            "moderate",
            "severe",
            "unknown"
          ]
        },
        "note": {
          "type": "text",
          "max": 500
        }
      }
    }
  },
  "medications": {
    "answers": {
      "status": {
        "type": "enum",
        "required": true,
        "values": [
          "has_items",
          "none",
          "unknown",
          "prefer_not_to_say"
        ]
      },
      "ramadan_fasting_intent": {
        "type": "enum",
        "values": [
          "yes",
          "no",
          "unsure"
        ]
      }
    },
    "items": {
      "max": 40,
      "fields": {
        "id": {
          "type": "uuid"
        },
        "code_system": {
          "type": "text",
          "max": 200
        },
        "code_code": {
          "type": "text",
          "max": 64
        },
        "display": {
          "type": "text",
          "max": 200
        },
        "strength": {
          "type": "text",
          "max": 60
        },
        "frequency": {
          "type": "enum",
          "required": true,
          "values": [
            "once_daily",
            "twice_daily",
            "three_times_daily",
            "four_times_daily",
            "as_needed",
            "weekly",
            "other",
            "unknown"
          ]
        },
        "started_year": {
          "type": "year"
        },
        "prescribed_by": {
          "type": "enum",
          "values": [
            "doctor",
            "pharmacist",
            "self",
            "unknown"
          ]
        },
        "adherence": {
          "type": "enum",
          "values": [
            "every_dose",
            "most_doses",
            "often_miss",
            "stopped",
            "unknown"
          ]
        },
        "note": {
          "type": "text",
          "max": 500
        }
      }
    }
  },
  "conditions": {
    "answers": {
      "status": {
        "type": "enum",
        "required": true,
        "values": [
          "has_items",
          "none_known",
          "unknown",
          "prefer_not_to_say"
        ]
      },
      "hepatitis_exposures": {
        "type": "enum_array",
        "max": 8,
        "values": [
          "non_clinic_injection",
          "surgery_or_dental",
          "barber_shaving",
          "piercing_or_tattoo",
          "shared_toothbrush_or_miswak",
          "blood_transfusion",
          "none",
          "unknown"
        ]
      },
      "tb_household_contact_2y": {
        "type": "enum",
        "values": [
          "yes",
          "no",
          "unknown"
        ]
      },
      "protect": {
        "type": "bool"
      }
    },
    "items": {
      "max": 40,
      "fields": {
        "id": {
          "type": "uuid"
        },
        "condition_key": {
          "type": "enum",
          "values": [
            "diabetes",
            "hypertension",
            "asthma",
            "hepatitis_b",
            "hepatitis_c",
            "tuberculosis",
            "thalassaemia_trait",
            "thyroid",
            "heart_disease",
            "kidney_disease",
            "mental_health",
            "other"
          ]
        },
        "code_system": {
          "type": "text",
          "max": 200
        },
        "code_code": {
          "type": "text",
          "max": 64
        },
        "display": {
          "type": "text",
          "max": 200
        },
        "clinical_status": {
          "type": "enum",
          "values": [
            "active",
            "resolved",
            "unknown"
          ]
        },
        "onset_year": {
          "type": "year"
        },
        "controlled": {
          "type": "enum",
          "values": [
            "yes",
            "no",
            "unsure"
          ]
        },
        "treatment_completed": {
          "type": "enum",
          "values": [
            "yes",
            "no",
            "unknown"
          ]
        },
        "note": {
          "type": "text",
          "max": 500
        }
      }
    }
  },
  "procedures": {
    "answers": {
      "status": {
        "type": "enum",
        "required": true,
        "values": [
          "has_items",
          "none",
          "unknown",
          "prefer_not_to_say"
        ]
      }
    },
    "items": {
      "max": 30,
      "fields": {
        "id": {
          "type": "uuid"
        },
        "kind": {
          "type": "enum",
          "values": [
            "surgery",
            "procedure"
          ]
        },
        "code_system": {
          "type": "text",
          "max": 200
        },
        "code_code": {
          "type": "text",
          "max": 64
        },
        "display": {
          "type": "text",
          "max": 200
        },
        "year": {
          "type": "year"
        },
        "facility_name": {
          "type": "text",
          "max": 120
        },
        "complications": {
          "type": "enum",
          "values": [
            "none",
            "yes",
            "unknown"
          ]
        },
        "note": {
          "type": "text",
          "max": 500
        }
      }
    }
  },
  "hospital_stays": {
    "answers": {
      "status": {
        "type": "enum",
        "required": true,
        "values": [
          "has_items",
          "none",
          "unknown",
          "prefer_not_to_say"
        ]
      }
    },
    "items": {
      "max": 30,
      "fields": {
        "id": {
          "type": "uuid"
        },
        "display": {
          "type": "text",
          "max": 200
        },
        "year": {
          "type": "year"
        },
        "facility_name": {
          "type": "text",
          "max": 120
        },
        "note": {
          "type": "text",
          "max": 500
        }
      }
    }
  },
  "family_history": {
    "answers": {
      "status": {
        "type": "enum",
        "required": true,
        "values": [
          "has_items",
          "none_known",
          "unknown",
          "prefer_not_to_say"
        ]
      },
      "parents_related": {
        "type": "enum",
        "values": [
          "first_cousin",
          "second_cousin",
          "other_relative",
          "not_related",
          "unknown",
          "prefer_not_to_say"
        ]
      },
      "spouse_related": {
        "type": "enum",
        "values": [
          "first_cousin",
          "second_cousin",
          "other_relative",
          "not_related",
          "not_married",
          "unknown",
          "prefer_not_to_say"
        ]
      }
    },
    "items": {
      "max": 40,
      "fields": {
        "id": {
          "type": "uuid"
        },
        "relationship": {
          "type": "enum",
          "required": true,
          "values": [
            "mother",
            "father",
            "sister",
            "brother",
            "son",
            "daughter",
            "grandparent",
            "aunt_uncle",
            "cousin",
            "other"
          ]
        },
        "condition_key": {
          "type": "enum",
          "values": [
            "diabetes",
            "hypertension",
            "heart_disease",
            "stroke",
            "cancer",
            "thalassaemia_trait",
            "thalassaemia_major",
            "hepatitis_b",
            "hepatitis_c",
            "tuberculosis",
            "mental_health",
            "kidney_disease",
            "asthma",
            "other"
          ]
        },
        "code_system": {
          "type": "text",
          "max": 200
        },
        "code_code": {
          "type": "text",
          "max": 64
        },
        "display": {
          "type": "text",
          "max": 200
        },
        "onset_age": {
          "type": "int",
          "min": 0,
          "max": 120
        },
        "deceased": {
          "type": "enum",
          "values": [
            "yes",
            "no",
            "unknown"
          ]
        },
        "note": {
          "type": "text",
          "max": 500
        }
      }
    }
  },
  "lifestyle": {
    "answers": {},
    "items": {
      "max": 8,
      "key_field": "item_key",
      "fields": {
        "item_key": {
          "type": "enum",
          "required": true,
          "values": [
            "tobacco_smoked",
            "smokeless_tobacco",
            "shisha",
            "alcohol",
            "physical_activity",
            "diet_pattern",
            "sleep",
            "occupation"
          ]
        },
        "answer": {
          "type": "enum",
          "required": true,
          "values": [
            "current",
            "former",
            "never",
            "unknown",
            "prefer_not_to_say"
          ]
        },
        "note": {
          "type": "text",
          "max": 300
        }
      },
      "variants": {
        "tobacco_smoked": {
          "per_day": {
            "type": "int",
            "min": 0,
            "max": 200
          },
          "years": {
            "type": "int",
            "min": 0,
            "max": 100
          }
        },
        "smokeless_tobacco": {
          "products": {
            "type": "enum_array",
            "max": 6,
            "values": [
              "naswar",
              "paan_with_tobacco",
              "paan_without_tobacco",
              "gutka_mainpuri",
              "chhalia_areca",
              "other"
            ]
          },
          "frequency": {
            "type": "enum",
            "values": [
              "daily",
              "weekly",
              "less_than_weekly"
            ]
          }
        },
        "shisha": {
          "frequency": {
            "type": "enum",
            "values": [
              "daily",
              "weekly",
              "less_than_weekly"
            ]
          }
        },
        "alcohol": {
          "frequency": {
            "type": "enum",
            "values": [
              "daily",
              "weekly",
              "monthly_or_less"
            ]
          }
        },
        "physical_activity": {
          "level": {
            "type": "enum",
            "values": [
              "inactive",
              "light",
              "moderate",
              "active"
            ]
          }
        },
        "diet_pattern": {
          "pattern": {
            "type": "enum",
            "values": [
              "mixed",
              "vegetarian",
              "low_salt",
              "diabetic",
              "other"
            ]
          }
        },
        "sleep": {
          "hours": {
            "type": "int",
            "min": 0,
            "max": 24
          }
        },
        "occupation": {
          "category": {
            "type": "enum",
            "values": [
              "student",
              "homemaker",
              "office",
              "manual_labour",
              "healthcare",
              "agriculture",
              "driver",
              "business",
              "unemployed",
              "retired",
              "other"
            ]
          }
        }
      }
    }
  },
  "womens_health": {
    "answers": {
      "applicable": {
        "type": "enum",
        "required": true,
        "values": [
          "yes",
          "no",
          "prefer_not_to_say"
        ]
      },
      "protect": {
        "type": "bool"
      }
    },
    "items": {
      "max": 6,
      "key_field": "item_key",
      "fields": {
        "item_key": {
          "type": "enum",
          "required": true,
          "values": [
            "pregnancy_status",
            "lmp",
            "gravida",
            "para",
            "contraception",
            "menopause"
          ]
        },
        "status": {
          "type": "enum",
          "required": true,
          "values": [
            "answered",
            "unknown",
            "prefer_not_to_say"
          ]
        }
      },
      "variants": {
        "pregnancy_status": {
          "value_code": {
            "type": "enum",
            "values": [
              "pregnant",
              "not_pregnant",
              "unsure"
            ]
          }
        },
        "lmp": {
          "value_date": {
            "type": "recent_date"
          }
        },
        "gravida": {
          "value_int": {
            "type": "int",
            "min": 0,
            "max": 30
          }
        },
        "para": {
          "value_int": {
            "type": "int",
            "min": 0,
            "max": 30
          }
        },
        "contraception": {
          "value_code": {
            "type": "enum",
            "values": [
              "none",
              "condom",
              "pill",
              "injection",
              "iud",
              "implant",
              "tubal_ligation",
              "natural",
              "other"
            ]
          }
        },
        "menopause": {
          "value_code": {
            "type": "enum",
            "values": [
              "yes",
              "no",
              "unsure"
            ]
          }
        }
      }
    }
  },
  "vaccinations": {
    "answers": {
      "status": {
        "type": "enum",
        "required": true,
        "values": [
          "has_items",
          "none",
          "unknown",
          "prefer_not_to_say"
        ]
      },
      "hbv_doses": {
        "type": "enum",
        "values": [
          "0",
          "1",
          "2",
          "3_or_more",
          "unknown"
        ]
      }
    },
    "items": {
      "max": 30,
      "fields": {
        "id": {
          "type": "uuid"
        },
        "vaccine_key": {
          "type": "enum",
          "required": true,
          "values": [
            "hepatitis_b",
            "covid_19",
            "tetanus",
            "influenza",
            "bcg",
            "polio",
            "measles",
            "typhoid",
            "hpv",
            "pneumococcal",
            "other"
          ]
        },
        "display": {
          "type": "text",
          "max": 120
        },
        "dose_number": {
          "type": "int",
          "min": 1,
          "max": 10
        },
        "date_precision": {
          "type": "enum",
          "required": true,
          "values": [
            "day",
            "year",
            "unknown"
          ]
        },
        "administered_on": {
          "type": "past_date"
        },
        "year": {
          "type": "year"
        }
      }
    }
  },
  "access_needs": {
    "answers": {
      "status": {
        "type": "enum",
        "required": true,
        "values": [
          "has_items",
          "none",
          "prefer_not_to_say"
        ]
      },
      "interpreter_needed": {
        "type": "enum",
        "values": [
          "yes",
          "no"
        ]
      },
      "interpreter_language": {
        "type": "enum",
        "values": [
          "urdu",
          "english",
          "punjabi",
          "sindhi",
          "pashto",
          "balochi",
          "saraiki",
          "sign_language",
          "other"
        ]
      }
    },
    "items": {
      "max": 10,
      "fields": {
        "id": {
          "type": "uuid"
        },
        "need_type": {
          "type": "enum",
          "required": true,
          "values": [
            "mobility",
            "hearing",
            "vision",
            "cognitive",
            "communication",
            "other"
          ]
        },
        "preferred_communication": {
          "type": "enum",
          "values": [
            "spoken",
            "written",
            "sign_language",
            "large_print",
            "easy_read"
          ]
        },
        "note": {
          "type": "text",
          "max": 300
        }
      }
    }
  },
  "care_preferences": {
    "answers": {
      "preferred_doctor_gender": {
        "type": "enum",
        "values": [
          "female",
          "male",
          "no_preference"
        ]
      },
      "preferred_language": {
        "type": "enum",
        "values": [
          "urdu",
          "english",
          "punjabi",
          "sindhi",
          "pashto",
          "balochi",
          "saraiki",
          "other"
        ]
      },
      "preferred_contact_channel": {
        "type": "enum",
        "values": [
          "whatsapp",
          "sms",
          "call",
          "email",
          "no_preference"
        ]
      }
    }
  },
  "documents": {
    "answers": {
      "uploaded_later": {
        "type": "bool"
      }
    }
  }
} as const;

export type SectionKey = keyof typeof INTAKE_SCHEMA | "review";
export type Payload = { answers?: Record<string, unknown>; items?: Record<string, unknown>[]; complete?: boolean };
export type ValidationResult = { ok: true } | { ok: false; code: string; path: string };

type FieldSpec = { type: string; values?: readonly string[]; min?: number; max?: number; required?: boolean };
type SectionSpec = {
  answers: Record<string, FieldSpec>;
  items?: { max: number; key_field?: string; fields: Record<string, FieldSpec>; variants?: Record<string, Record<string, FieldSpec>> };
};

class Invalid extends Error {
  code: string;
  path: string;
  constructor(path: string, code = "invalid_section_payload") {
    super(code);
    this.code = code;
    this.path = path;
  }
}

const isBlank = (v: unknown) => v === undefined || v === null;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function localToday(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function checkField(path: string, spec: FieldSpec, value: unknown, now: Date) {
  if (isBlank(value)) {
    if (spec.required) throw new Invalid(path);
    return;
  }
  const t = spec.type;
  if (["text", "enum", "phone", "uuid", "past_date", "recent_date"].includes(t) && typeof value !== "string") throw new Invalid(path);
  const s = value as string;
  switch (t) {
    case "text":
      if (s.trim().length < (spec.min ?? 1) || s.length > (spec.max ?? 0)) throw new Invalid(path);
      return;
    case "enum":
      if (!spec.values?.includes(s)) throw new Invalid(path);
      return;
    case "phone":
      if (!/^\+?[0-9][0-9 ()-]{6,19}$/.test(s)) throw new Invalid(path);
      return;
    case "uuid":
      if (!UUID.test(s)) throw new Invalid(path);
      return;
    case "bool":
      if (typeof value !== "boolean") throw new Invalid(path);
      return;
    case "int":
    case "year": {
      if (typeof value !== "number" || !Number.isInteger(value)) throw new Invalid(path);
      if (t === "year" && (value < 1900 || value > now.getFullYear())) throw new Invalid(path);
      if (t === "int" && (value < (spec.min ?? 0) || value > (spec.max ?? 0))) throw new Invalid(path);
      return;
    }
    case "past_date":
    case "recent_date": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Invalid(path);
      const d = new Date(`${s}T00:00:00Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new Invalid(path);
      const today = localToday(now);
      if (s > today || s < "1900-01-01") throw new Invalid(path);
      if (t === "recent_date") {
        const floor = new Date(`${today}T00:00:00Z`);
        floor.setUTCDate(floor.getUTCDate() - 366);
        if (s < floor.toISOString().slice(0, 10)) throw new Invalid(path);
      }
      return;
    }
    case "enum_array": {
      if (!Array.isArray(value) || value.length > (spec.max ?? 0)) throw new Invalid(path);
      const seen = new Set<string>();
      for (const el of value) {
        if (typeof el !== "string" || !spec.values?.includes(el) || seen.has(el)) throw new Invalid(path);
        seen.add(el);
      }
      return;
    }
    default:
      throw new Invalid(path);
  }
}

function checkObject(path: string, specs: Record<string, FieldSpec>, obj: unknown, now: Date) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Invalid(path);
  const o = obj as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!(k in specs)) throw new Invalid(`${path}.${k}`);
  for (const [k, spec] of Object.entries(specs)) checkField(`${path}.${k}`, spec, o[k], now);
}

/** Mirrors authz.intake_validate(). Same refusal codes and key paths. */
export function validateSection(section: string, payload: unknown, now = new Date()): ValidationResult {
  try {
    const spec = (INTAKE_SCHEMA as unknown as Record<string, SectionSpec>)[section];
    if (!spec) throw new Invalid("$", "invalid_section");
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Invalid("$");
    const p = payload as Record<string, unknown>;
    for (const k of Object.keys(p)) {
      if (!["answers", "items", "complete"].includes(k) || (k === "items" && !spec.items)) throw new Invalid(k);
    }
    if ("complete" in p && typeof p.complete !== "boolean") throw new Invalid("complete");
    const answers = (p.answers ?? {}) as Record<string, unknown>;
    checkObject("answers", spec.answers, answers, now);
    const items = p.items ?? [];
    if (!Array.isArray(items)) throw new Invalid("items");
    if (spec.items && items.length > spec.items.max) throw new Invalid("items");
    const keys = new Set<string>();
    const ids = new Set<string>();
    items.forEach((raw, i) => {
      const item = raw as Record<string, unknown>;
      let fields = spec.items?.fields ?? {};
      const keyField = spec.items?.key_field;
      if (keyField && item && typeof item === "object") {
        const key = item[keyField] as string | undefined;
        if (key && spec.items?.variants?.[key]) fields = { ...fields, ...spec.items.variants[key] };
        if (key !== undefined && keys.has(key)) throw new Invalid(`items[${i}].${keyField}`);
        if (key !== undefined) keys.add(key);
      }
      checkObject(`items[${i}]`, fields, item, now);
      if (!isBlank(item.id)) {
        if (ids.has(item.id as string)) throw new Invalid(`items[${i}].id`);
        ids.add(item.id as string);
      }
      if (isBlank(item.code_code) !== isBlank(item.code_system)) throw new Invalid(`items[${i}].code_code`);
      const display = typeof item.display === "string" ? item.display.trim() : "";
      if ("display" in fields && !display && !(section === "vaccinations" && item.vaccine_key !== "other")) {
        throw isBlank(item.code_code)
          ? new Invalid(`items[${i}].display`, "uncoded_entry_requires_description")
          : new Invalid(`items[${i}].display`);
      }
      if (section === "vaccinations" &&
          ((item.date_precision === "day") !== !isBlank(item.administered_on) ||
           (item.date_precision === "year") !== !isBlank(item.year))) {
        throw new Invalid(`items[${i}].date_precision`);
      }
      if (section === "womens_health" && item.status !== "answered" &&
          (!isBlank(item.value_code) || !isBlank(item.value_int) || !isBlank(item.value_date))) {
        throw new Invalid(`items[${i}].status`);
      }
      if (section === "conditions" && !isBlank(item.treatment_completed) && item.condition_key !== "tuberculosis") {
        throw new Invalid(`items[${i}].treatment_completed`);
      }
    });
    const statusValues = (spec.answers.status?.values ?? []) as readonly string[];
    if (statusValues.includes("has_items") && items.length > 0 && answers.status !== "has_items") throw new Invalid("answers.status");
    if (section === "womens_health" && answers.applicable !== "yes" && items.length > 0) throw new Invalid("answers.applicable");
    if (section === "emergency_contact") {
      if (answers.none === true) {
        if (!isBlank(answers.name) || !isBlank(answers.phone) || !isBlank(answers.relation)) throw new Invalid("answers.none");
      } else if (isBlank(answers.name) || isBlank(answers.phone)) {
        throw new Invalid(isBlank(answers.name) ? "answers.name" : "answers.phone");
      }
    }
    return { ok: true };
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, code: e.code, path: e.path };
    throw e;
  }
}
