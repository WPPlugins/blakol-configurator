<?php
/**
 * Request arguments and response shape for multistep STEPs.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Api\Schema;
defined( 'ABSPATH' ) || exit;
final class StepSchema {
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
			'step_key'        => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_key',
			],
			'title'           => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'description'     => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_textarea_field',
			],
			'nav_label'       => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'sort_order'      => [
				'type'              => 'integer',
				'required'          => false,
				'sanitize_callback' => 'absint',
			],
			'branching_rules' => [
				'type'     => [ 'object', 'null' ],
				'required' => false,
			],
		];
	}
	public static function update_args(): array {
		return self::id_arg() + [
			'step_key'        => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_key',
			],
			'title'           => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'description'     => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_textarea_field',
			],
			'nav_label'       => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'sort_order'      => [
				'type'              => 'integer',
				'required'          => false,
				'sanitize_callback' => 'absint',
			],
			'branching_rules' => [
				'type'     => [ 'object', 'null' ],
				'required' => false,
			],
		];
	}
	public static function response_schema(): array {
		return [
			'$schema'    => 'http://json-schema.org/draft-04/schema#',
			'title'      => 'blakol_cfw_step',
			'type'       => 'object',
			'properties' => [
				'id'             => [ 'type' => 'integer' ],
				'formId'         => [ 'type' => 'integer' ],
				'key'            => [ 'type' => 'string' ],
				'title'          => [ 'type' => [ 'string', 'null' ] ],
				'description'    => [ 'type' => [ 'string', 'null' ] ],
				'navLabel'       => [ 'type' => [ 'string', 'null' ] ],
				'sortOrder'      => [ 'type' => 'integer' ],
				'branchingRules' => [ 'type' => [ 'object', 'null' ] ],
			],
		];
	}
}
