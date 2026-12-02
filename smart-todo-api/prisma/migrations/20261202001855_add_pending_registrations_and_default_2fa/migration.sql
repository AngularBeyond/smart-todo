-- AlterTable
ALTER TABLE `users` MODIFY `is_two_factor_enabled` BOOLEAN NOT NULL DEFAULT true;

-- Enable 2FA for all existing accounts
UPDATE `users` SET `is_two_factor_enabled` = true;

-- CreateTable
CREATE TABLE `pending_registrations` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(50) NOT NULL,
    `last_name` VARCHAR(50) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `token_hash` VARCHAR(255) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 1,
    `cooldown_until` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pending_registrations_email_key`(`email`),
    UNIQUE INDEX `pending_registrations_token_hash_key`(`token_hash`),
    INDEX `idx_pending_registrations_email`(`email`),
    INDEX `idx_pending_registrations_token_hash`(`token_hash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
