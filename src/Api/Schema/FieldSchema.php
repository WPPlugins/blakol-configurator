<?php
/**
 * Request arguments and response shape for FORM fields.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Api\Schema;
defined( 'ABSPATH' ) || exit;
final class FieldSchema {
	public static function id_arg(): array {
		return [
			'id' => [
				'type'              => 'integer',
				'required'          => true,
				'sanitize_callback' => 'absint',
				'validate_callback' => static function ( $value ): bool {
					return is_numeric( $value ) && (int) $value > 0;
				},
			],
		];
	}
	public static function form_id_arg(): array {
		return [
			'id' => [
				'type'              => 'integer',
				'required'          => true,
				'sanitize_callback' => 'absint',
				'validate_callback' => static function ( $value ): bool {
					return is_numeric( $value ) && (int) $value > 0;
				},
			],
		];
	}
	public static function create_args(): array {
		return self::form_id_arg() + [
			'key'             => [
				'type'              => 'string',
				'required'          => true,
				'sanitize_callback' => 'sanitize_key',
			],
			'type'            => [
				'type'              => 'string',
				'required'          => true,
				'sanitize_callback' => 'sanitize_key',
			],
			'label'           => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'placeholder'     => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'help_text'       => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'required'        => [
				'type'     => 'boolean',
				'required' => false,
				'default'  => false,
			],
			'sort_order'      => [
				'type'              => 'integer',
				'required'          => false,
				'sanitize_callback' => 'absint',
			],
			'step_id'         => [
				'type'     => [ 'integer', 'null' ],
				'required' => false,
			],
			'parent_field_id' => [
				'type'     => [ 'integer', 'null' ],
				'required' => false,
			],
			'config'          => [
				'type'     => 'object',
				'required' => false,
			],
			'pricing'         => [
				'type'     => [ 'object', 'null' ],
				'required' => false,
			],
			'conditions'      => [
				'type'     => [ 'object', 'null' ],
				'required' => false,
			],
		];
	}
	public static function update_args(): array {
		return self::id_arg() + [
			'key'             => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_key',
			],
			'type'            => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_key',
			],
			'label'           => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'placeholder'     => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'help_text'       => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'required'        => [
				'type'     => 'boolean',
				'required' => false,
			],
			'sort_order'      => [
				'type'              => 'integer',
				'required'          => false,
				'sanitize_callback' => 'absint',
			],
			'step_id'         => [
				'type'     => [ 'integer', 'null' ],
				'required' => false,
			],
			'parent_field_id' => [
				'type'     => [ 'integer', 'null' ],
				'required' => false,
			],
			'config'          => [
				'type'     => 'object',
				'required' => false,
			],
			'pricing'         => [
				'type'     => [ 'object', 'null' ],
				'required' => false,
			],
			'conditions'      => [
				'type'     => [ 'object', 'null' ],
				'required' => false,
			],
		];
	}
	public static function response_schema(): array {
		return [
			'$schema'    => 'http://json-schema.org/draft-04/schema#',
			'title'      => 'blakol_cfw_field',
			'type'       => 'object',
			'properties' => [
				'id'            => [ 'type' => 'integer' ],
				'formId'        => [ 'type' => 'integer' ],
				'parentFieldId' => [ 'type' => [ 'integer', 'null' ] ],
				'stepId'        => [ 'type' => [ 'integer', 'null' ] ],
				'key'           => [ 'type' => 'string' ],
				'type'          => [ 'type' => 'string' ],
				'label'         => [ 'type' => [ 'string', 'null' ] ],
				'placeholder'   => [ 'type' => [ 'string', 'null' ] ],
				'helpText'      => [ 'type' => [ 'string', 'null' ] ],
				'required'      => [ 'type' => 'boolean' ],
				'sortOrder'     => [ 'type' => 'integer' ],
				'config'        => [ 'type' => 'object' ],
				'pricing'       => [ 'type' => [ 'object', 'null' ] ],
				'conditions'    => [ 'type' => [ 'object', 'null' ] ],
			],
		];
	}
}
