// src/context/VoiceFormBridge.ts
import type { IMedication, IDoctor } from '../models';

export interface MedicationFormAdapter {
  isMounted: boolean;
  isOpen: boolean;
  openModal: (initialData?: Partial<IMedication>) => void;
  closeModal: () => void;
  setFormData: (data: Partial<IMedication>) => void;
  getFormData: () => Partial<IMedication>;
  submitForm: () => Promise<{ success: boolean; message: string }>;
  getMedicationsList: () => IMedication[];
}

export interface AppointmentFormAdapter {
  isMounted: boolean;
  isOpen: boolean;
  openBooking: (doctor: IDoctor, slot?: string, details?: { patientName?: string; reasonForVisit?: string; consultationType?: 'physical' | 'online' }) => void;
  closeBooking: () => void;
  setBookingDetails: (details: { slot?: string; patientName?: string; reasonForVisit?: string; consultationType?: 'physical' | 'online' }) => void;
  getBookingDetails: () => any;
  submitBooking: () => Promise<{ success: boolean; message: string }>;
}

class FormBridgeRegistry {
  private medicationAdapter: MedicationFormAdapter | null = null;
  private appointmentAdapter: AppointmentFormAdapter | null = null;
  private onFormChangeListeners: Set<() => void> = new Set();

  // Medication Registration
  public registerMedicationForm(adapter: MedicationFormAdapter): () => void {
    this.medicationAdapter = adapter;
    this.notifyChange();
    return () => {
      if (this.medicationAdapter === adapter) {
        this.medicationAdapter = null;
        this.notifyChange();
      }
    };
  }

  public getMedicationAdapter(): MedicationFormAdapter | null {
    return this.medicationAdapter;
  }

  // Appointment Registration
  public registerAppointmentForm(adapter: AppointmentFormAdapter): () => void {
    this.appointmentAdapter = adapter;
    this.notifyChange();
    return () => {
      if (this.appointmentAdapter === adapter) {
        this.appointmentAdapter = null;
        this.notifyChange();
      }
    };
  }

  public getAppointmentAdapter(): AppointmentFormAdapter | null {
    return this.appointmentAdapter;
  }

  // Subscriptions for manual edits invalidating confirmations
  public subscribe(listener: () => void): () => void {
    this.onFormChangeListeners.add(listener);
    return () => {
      this.onFormChangeListeners.delete(listener);
    };
  }

  public notifyChange(): void {
    this.onFormChangeListeners.forEach((l) => {
      try {
        l();
      } catch (_) {}
    });
  }
}

export const formBridge = new FormBridgeRegistry();
