<?php
/**
 * Request arguments and response shape for FORM assignments.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Api\Schema;
use Blakol\Configurator\Domain\Assignment;
defined( 'ABSPATH' ) || exit;
final class AssignmentSchema {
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
			'object_type' => [
				'type'              => 'string',
				'required'          => true,
				'enum'              => [
					Assignment::OBJECT_PRODUCT,
					Assignment::OBJECT_CATEGORY,
					Assignment::OBJECT_TAG,
					Assignment::OBJECT_ALL,
				],
				'sanitize_callback' => 'sanitize_key',
			],
			'object_id'   => [
				'type'              => [ 'integer', 'null' ],
				'required'          => false,
				'sanitize_callback' => static function ( $value ) {
					return null === $value ? null : absint( $value );
				},
			],
			'priority'    => [
				'type'              => 'integer',
				'required'          => false,
				'sanitize_callback' => 'absint',
			],
		];
	}
	public static function response_schema(): array {
		return [
			'$schema'    => 'http://json-schema.org/draft-04/schema#',
			'title'      => 'blakol_cfw_assignment',
			'type'       => 'object',
			'properties' => [
				'id'         => [ 'type' => 'integer' ],
				'objectType' => [ 'type' => 'string' ],
				'objectId'   => [ 'type' => [ 'integer', 'null' ] ],
				'label'      => [ 'type' => 'string' ],
				'priority'   => [ 'type' => 'integer' ],
				'isEnabled'  => [ 'type' => 'boolean' ],
			],
		];
	}
}
