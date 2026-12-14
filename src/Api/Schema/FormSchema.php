<?php
/**
 * Request arguments and response shapes for the `/forms` resource.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Api\Schema;
use Blakol\Configurator\Domain\Form;
defined( 'ABSPATH' ) || exit;
final class FormSchema {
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
	public static function create_args(): array {
		return [
			'name'         => [
				'type'              => 'string',
				'required'          => true,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'slug'         => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_title',
			],
			'display_mode' => [
				'type'              => 'string',
				'required'          => false,
				'default'           => Form::DISPLAY_EMBEDDED,
				'sanitize_callback' => 'sanitize_key',
			],
		];
	}
	public static function update_args(): array {
		return self::id_arg() + [
			'name'         => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_text_field',
			],
			'slug'         => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_title',
			],
			'status'       => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_key',
			],
			'display_mode' => [
				'type'              => 'string',
				'required'          => false,
				'sanitize_callback' => 'sanitize_key',
			],
			'settings'     => [
				'type'     => 'object',
				'required' => false,
			],
		];
	}
	public static function summary_schema(): array {
		return [
			'$schema'    => 'http://json-schema.org/draft-04/schema#',
			'title'      => 'blakol_cfw_form_summary',
			'type'       => 'object',
			'properties' => [
				'id'          => [ 'type' => 'integer' ],
				'uuid'        => [ 'type' => 'string' ],
				'name'        => [ 'type' => 'string' ],
				'slug'        => [ 'type' => 'string' ],
				'status'      => [ 'type' => 'string' ],
				'displayMode' => [ 'type' => 'string' ],
				'fieldsCount' => [ 'type' => 'integer' ],
				'version'     => [ 'type' => 'integer' ],
				'updatedAt'   => [ 'type' => 'string' ],
			],
		];
	}
	public static function detail_schema(): array {
		$schema                            = self::summary_schema();
		$schema['title']                   = 'blakol_cfw_form_detail';
		$schema['properties']['settings']  = [ 'type' => 'object' ];
		$schema['properties']['authorId']  = [ 'type' => [ 'integer', 'null' ] ];
		$schema['properties']['createdAt'] = [ 'type' => 'string' ];
		return $schema;
	}
}
