package com.teachdash.accounts.domain;

/** How set-password, reset and email verification links reach their owner (accounts R17, R21). */
public enum MailDelivery {
	SMTP,
	RESPONSE
}
