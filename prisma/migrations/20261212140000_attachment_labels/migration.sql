-- Existing attachments remain available. Labels are optional.
ALTER TABLE `Attachment` ADD COLUMN `label` VARCHAR(100) NULL;
