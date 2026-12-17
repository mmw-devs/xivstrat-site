export interface DutyMechanic {
  name?: string
  title?: string
  href?: string
  [key: string]: unknown
}

export interface DutyPhase {
  href: string
  title: string
  subtitle?: string
  name: string
  mechanics: DutyMechanic[]
}

export interface DutyLink {
  title: string
  href: string
}
