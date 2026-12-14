<?php
/**
 * A field type that takes file uploads.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes;
use Blakol\Configurator\Domain\Field;
use WP_Error;
defined( 'ABSPATH' ) || exit;
interface UploadFieldType {
	public function upload_limit( Field $field ): int;
	public function upload_total_bytes( Field $field ): int;
	public function check_upload( array $file, Field $field );
	public function store_upload( array $file, Field $field, ?int $user_id, string $subfolder );
}
