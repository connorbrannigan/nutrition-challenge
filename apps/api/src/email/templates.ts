import type { EmailMessage } from './sender';

// Plain-text emails. Links are built by the caller from APP_BASE_URL and a one-time token.

type Message = Omit<EmailMessage, 'to'>;
type Role = 'admin' | 'participant';

export const invitationEmail = (gymName: string, role: Role, link: string): Message => ({
  subject: `You're invited to join ${gymName}`,
  text: `You've been invited to join ${gymName} as ${role === 'admin' ? 'an admin' : 'a participant'} on Nutrition Challenge.\n\nAccept or decline the invitation here (the link expires in 7 days):\n${link}\n\nIf you weren't expecting this, you can ignore this email.`,
});

export const passwordResetEmail = (link: string): Message => ({
  subject: 'Reset your Nutrition Challenge password',
  text: `Someone asked to reset the password for this email address.\n\nSet a new password here (the link works once and expires in 1 hour):\n${link}\n\nIf this wasn't you, ignore this email; your password has not changed.`,
});

export const signUpConfirmationEmail = (gymName: string, link: string): Message => ({
  subject: 'Confirm your email address',
  text: `Thanks for asking to join ${gymName}.\n\nConfirm your email address here (the link expires in 24 hours):\n${link}\n\nAfter you confirm, a gym admin will review your request.`,
});

export const emailChangeConfirmationEmail = (link: string): Message => ({
  subject: 'Confirm your new email address',
  text: `Confirm this as the new email address for your Nutrition Challenge account (the link expires in 24 hours):\n${link}\n\nUntil you confirm, your old address stays in use.`,
});

export const joinApprovedEmail = (gymName: string, link: string): Message => ({
  subject: `You've joined ${gymName}`,
  text: `Your request to join ${gymName} was approved.\n\nSign in here:\n${link}`,
});

export const alreadyRegisteredEmail = (gymName: string, joinLink: string): Message => ({
  subject: `Sign in to join ${gymName}`,
  text: `Someone used this email address to sign up for ${gymName}, but you already have an account.\n\nSign in, then open the join link again to request to join:\n${joinLink}\n\nIf this wasn't you, you can ignore this email.`,
});
